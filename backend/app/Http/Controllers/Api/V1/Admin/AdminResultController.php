<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Domain\Attempts\AttemptLifecycleService;
use App\Domain\Audit\AuditLogger;
use App\Domain\Results\ResultReleaseService;
use App\Domain\Support\CsvSanitizer;
use App\Domain\Support\SqlLike;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Http\ApiResponse;
use App\Http\Requests\Admin\ActionReasonRequest;
use App\Http\Requests\Admin\FilterAttemptsRequest;
use App\Http\Requests\Admin\FilterResultsRequest;
use App\Http\Resources\Admin\AdminResultResource;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\ExamVersionQuestion;
use App\Models\Result;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

final class AdminResultController
{
    public function __construct(
        private readonly ResultReleaseService $releaseService,
        private readonly AttemptLifecycleService $attemptLifecycleService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(FilterResultsRequest $request): JsonResponse
    {
        Gate::authorize('manageAny', Result::class);

        $perPage = $request->perPage(15, 50);
        $paginator = $this->filteredQuery($request)->orderByDesc('submitted_at')->paginate($perPage);

        return ApiResponse::success(
            ['results' => AdminResultResource::collection($paginator->items())->resolve($request)],
            'Student results retrieved.',
            extraMeta: [
                'pagination' => [
                    'current_page' => $paginator->currentPage(),
                    'per_page' => $paginator->perPage(),
                    'total' => $paginator->total(),
                    'last_page' => $paginator->lastPage(),
                ],
            ],
            request: $request,
        );
    }

    public function attempts(FilterAttemptsRequest $request): JsonResponse
    {
        Gate::authorize('manageAny', ExamAttempt::class);

        $search = $request->searchTerm();
        $examId = $request->trimmedString('exam_id');
        $status = $request->trimmedString('status');
        $perPage = $request->perPage(15, 50);

        $query = ExamAttempt::query()->with(['user', 'exam', 'version']);

        if ($search !== '') {
            $pattern = SqlLike::containsPattern($search);
            $query->whereHas('user', fn (Builder $q) => $q
                ->whereRaw(SqlLike::expression('name'), [$pattern])
                ->orWhereRaw(SqlLike::expression('email'), [$pattern]));
        }
        if ($examId !== '') {
            $query->whereHas('exam', fn (Builder $q) => $q->where('public_id', $examId));
        }
        if ($status !== '') {
            $query->where('status', $status);
        }

        $paginator = $query->orderByDesc('started_at')->paginate($perPage);

        $attempts = collect($paginator->items())->map(static fn (ExamAttempt $a): array => [
            'id' => $a->public_id,
            'attempt_number' => $a->attempt_number,
            'status' => $a->status->value,
            'started_at' => $a->started_at->toIso8601ZuluString(),
            'expires_at' => $a->expires_at->toIso8601ZuluString(),
            'submitted_at' => $a->submitted_at?->toIso8601ZuluString(),
            'void_reason' => $a->void_reason,
            'voided_at' => $a->voided_at?->toIso8601ZuluString(),
            'student' => $a->user ? [
                'id' => $a->user->public_id,
                'name' => $a->user->name,
                'email' => $a->user->email,
                'status' => $a->user->status->value,
            ] : null,
            'exam' => $a->exam ? [
                'id' => $a->exam->public_id,
                'slug' => $a->exam->slug,
                'title' => $a->version?->title,
                'version_number' => $a->version?->version_number,
            ] : null,
        ])->all();

        return ApiResponse::success(
            ['attempts' => $attempts],
            'Examination attempts retrieved.',
            extraMeta: [
                'pagination' => [
                    'current_page' => $paginator->currentPage(),
                    'per_page' => $paginator->perPage(),
                    'total' => $paginator->total(),
                    'last_page' => $paginator->lastPage(),
                ],
            ],
            request: $request,
        );
    }

    public function show(Request $request, Result $result): JsonResponse
    {
        Gate::authorize('view', $result);

        $result->load(['attempt.attemptQuestions.versionQuestion', 'attempt.attemptQuestions.answer', 'user', 'exam', 'version']);

        $breakdown = [];
        if ($result->attempt !== null) {
            foreach ($result->attempt->attemptQuestions as $aq) {
                $vq = $aq->versionQuestion;
                $ans = $aq->answer;
                $breakdown[] = [
                    'position' => $aq->position,
                    'question_text' => $vq->question_text_snapshot,
                    'correct_answer' => $vq->correct_answer_snapshot,
                    'selected_option' => $ans?->selected_option,
                    'is_correct' => $ans !== null && $ans->is_correct === true,
                    'marks_awarded' => $ans !== null && $ans->marks_awarded !== null ? $ans->marks_awarded : '0.00',
                    'marks' => $vq->marks,
                ];
            }
        }

        return ApiResponse::success([
            'result' => (new AdminResultResource($result))->resolve($request),
            'breakdown' => $breakdown,
        ], 'Result details retrieved.', request: $request);
    }

    public function release(ActionReasonRequest $request, Result $result): JsonResponse
    {
        Gate::authorize('manageVisibility', $result);

        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->releaseService->release($result, $actor, (string) $request->validated('reason'));
        $updated->load(['attempt', 'user', 'exam', 'version']);

        return ApiResponse::success(
            ['result' => (new AdminResultResource($updated))->resolve($request)],
            'Result released.',
            request: $request,
        );
    }

    public function withhold(ActionReasonRequest $request, Result $result): JsonResponse
    {
        Gate::authorize('manageVisibility', $result);

        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->releaseService->withhold($result, $actor, (string) $request->validated('reason'));
        $updated->load(['attempt', 'user', 'exam', 'version']);

        return ApiResponse::success(
            ['result' => (new AdminResultResource($updated))->resolve($request)],
            'Result withheld.',
            request: $request,
        );
    }

    public function voidAttempt(ActionReasonRequest $request, ExamAttempt $attempt): JsonResponse
    {
        Gate::authorize('void', $attempt);

        /** @var User $actor */
        $actor = $request->user();
        $voided = $this->attemptLifecycleService->voidAttempt($attempt, $actor, (string) $request->validated('reason'));

        return ApiResponse::success([
            'attempt' => [
                'id' => $voided->public_id,
                'status' => $voided->status->value,
                'void_reason' => $voided->void_reason,
                'voided_at' => $voided->voided_at?->toIso8601ZuluString(),
            ],
        ], 'Attempt voided.', request: $request);
    }

    public function exportCsv(FilterResultsRequest $request): Response
    {
        Gate::authorize('manageAny', Result::class);

        /** @var User $actor */
        $actor = $request->user();
        $rows = $this->filteredQuery($request)
            ->orderByDesc('submitted_at')
            ->limit(2000)
            ->get();

        $lines = [
            CsvSanitizer::encodeRow([
                'result_id',
                'student_name',
                'student_email',
                'exam_title',
                'attempt_number',
                'score',
                'total_marks',
                'percentage',
                'passed',
                'correct_count',
                'incorrect_count',
                'unanswered_count',
                'visibility',
                'submitted_at_utc',
            ]),
        ];

        foreach ($rows as $result) {
            $lines[] = CsvSanitizer::encodeRow([
                $result->public_id,
                $result->user->name ?? '',
                $result->user->email ?? '',
                $result->version->title ?? '',
                $result->attempt->attempt_number ?? 1,
                $result->score,
                $result->total_marks,
                $result->percentage,
                $result->passed ? 'PASSED' : 'FAILED',
                $result->correct_count,
                $result->incorrect_count,
                $result->unanswered_count,
                $result->visibility->value,
                $result->submitted_at->toIso8601ZuluString(),
            ]);
        }

        $this->auditLogger->record(
            AuditAction::ResultsExported,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'results',
            metadata: ['exported_count' => $rows->count()],
        );

        return response(implode('', $lines), 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="student-results.csv"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function examReport(Request $request, Exam $exam): JsonResponse
    {
        Gate::authorize('manage', $exam);

        $exam->load(['currentVersion.versionQuestions.question']);
        $version = $exam->currentVersion;

        $percentages = Result::query()
            ->where('exam_id', $exam->id)
            ->orderBy('percentage')
            ->pluck('percentage')
            ->map(static fn (string $p): float => (float) $p)
            ->values();

        /** @var object{total_results: int|string, passed_count: int|string|null, avg_score: string|float|null, max_score: string|float|null, min_score: string|float|null, avg_percentage: string|float|null}|null $stats */
        $stats = DB::table('results')
            ->where('exam_id', $exam->id)
            ->selectRaw('COUNT(*) as total_results, AVG(score) as avg_score, MAX(score) as max_score, MIN(score) as min_score, AVG(percentage) as avg_percentage, SUM(CASE WHEN passed = 1 THEN 1 ELSE 0 END) as passed_count')
            ->first();

        $totalResults = $stats !== null ? (int) $stats->total_results : 0;
        $passedCount = $stats !== null && $stats->passed_count !== null ? (int) $stats->passed_count : 0;
        $medianPercentage = null;
        if ($percentages->count() > 0) {
            $mid = intdiv($percentages->count(), 2);
            $medianPercentage = $percentages->count() % 2 === 1
                ? round($percentages[$mid], 2)
                : round(($percentages[$mid - 1] + $percentages[$mid]) / 2, 2);
        }

        $items = [];
        if ($version !== null) {
            // Order results to identify top and bottom quartiles for cohort item discrimination.
            $rankedAttemptIds = Result::query()
                ->where('exam_id', $exam->id)
                ->where('exam_version_id', $version->id)
                ->orderByDesc('score')
                ->pluck('attempt_id')
                ->all();

            $cohortSize = max(1, (int) floor(count($rankedAttemptIds) * 0.27));
            $canComputeDiscrimination = count($rankedAttemptIds) >= 4;
            $topAttemptIds = $canComputeDiscrimination ? array_slice($rankedAttemptIds, 0, $cohortSize) : [];
            $bottomAttemptIds = $canComputeDiscrimination ? array_slice($rankedAttemptIds, -$cohortSize) : [];

            /** @var ExamVersionQuestion $vq */
            foreach ($version->versionQuestions as $vq) {
                $rows = DB::table('attempt_questions')
                    ->join('exam_attempts', 'attempt_questions.attempt_id', '=', 'exam_attempts.id')
                    ->leftJoin('attempt_answers', 'attempt_questions.id', '=', 'attempt_answers.attempt_question_id')
                    ->where('attempt_questions.exam_version_question_id', $vq->id)
                    ->whereIn('exam_attempts.status', ['submitted', 'auto_submitted'])
                    ->select([
                        'exam_attempts.id as attempt_id',
                        'attempt_answers.selected_option',
                        'attempt_answers.is_correct',
                    ])
                    ->get();

                $totalResponses = $rows->count();
                $correct = 0;
                $incorrect = 0;
                $unanswered = 0;
                $dist = ['A' => 0, 'B' => 0, 'C' => 0, 'D' => 0];
                $topCorrect = 0;
                $bottomCorrect = 0;

                foreach ($rows as $row) {
                    $opt = is_string($row->selected_option) ? strtoupper($row->selected_option) : null;
                    if ($opt !== null && isset($dist[$opt])) {
                        $dist[$opt]++;
                    }

                    $isRight = (bool) $row->is_correct;
                    if ($opt === null) {
                        $unanswered++;
                    } elseif ($isRight) {
                        $correct++;
                    } else {
                        $incorrect++;
                    }

                    if ($canComputeDiscrimination) {
                        if ($isRight && in_array($row->attempt_id, $topAttemptIds, true)) {
                            $topCorrect++;
                        }
                        if ($isRight && in_array($row->attempt_id, $bottomAttemptIds, true)) {
                            $bottomCorrect++;
                        }
                    }
                }

                $items[] = [
                    'position' => $vq->sort_order,
                    'question_text' => $vq->question_text_snapshot,
                    'difficulty' => $vq->question !== null ? $vq->question->difficulty->value : 'medium',
                    'marks' => $vq->marks,
                    'total_responses' => $totalResponses,
                    'correct_count' => $correct,
                    'incorrect_count' => $incorrect,
                    'unanswered_count' => $unanswered,
                    'correct_rate' => $totalResponses > 0 ? round(($correct / $totalResponses) * 100, 2) : null,
                    'discrimination_index' => $canComputeDiscrimination
                        ? round(($topCorrect / $cohortSize) - ($bottomCorrect / $cohortSize), 2)
                        : null,
                    'option_distribution' => $dist,
                ];
            }
        }

        return ApiResponse::success([
            'exam' => [
                'id' => $exam->public_id,
                'title' => $version !== null ? $version->title : $exam->slug,
                'status' => $exam->status->value,
                'version_number' => $version?->version_number,
                'total_marks' => $version !== null ? $version->total_marks : '0.00',
                'pass_marks' => $version !== null ? $version->pass_marks : '0.00',
            ],
            'summary' => [
                'total_results' => $totalResults,
                'passed_count' => $passedCount,
                'pass_rate' => $totalResults > 0 ? round(($passedCount / $totalResults) * 100, 2) : null,
                'avg_score' => $stats !== null && $stats->avg_score !== null ? round((float) $stats->avg_score, 2) : null,
                'max_score' => $stats !== null && $stats->max_score !== null ? round((float) $stats->max_score, 2) : null,
                'min_score' => $stats !== null && $stats->min_score !== null ? round((float) $stats->min_score, 2) : null,
                'avg_percentage' => $stats !== null && $stats->avg_percentage !== null ? round((float) $stats->avg_percentage, 2) : null,
                'median_percentage' => $medianPercentage,
            ],
            'items' => $items,
        ], 'Examination report retrieved.', request: $request);
    }

    /**
     * @return Builder<Result>
     */
    private function filteredQuery(FilterResultsRequest $request): Builder
    {
        $search = $request->searchTerm();
        $examId = $request->trimmedString('exam_id');
        $visibility = $request->trimmedString('visibility');
        $dateFrom = $request->trimmedString('date_from');
        $dateTo = $request->trimmedString('date_to');

        $query = Result::query()->with(['attempt', 'user', 'exam', 'version']);

        if ($search !== '') {
            $pattern = SqlLike::containsPattern($search);
            $query->whereHas('user', fn (Builder $q) => $q
                ->whereRaw(SqlLike::expression('name'), [$pattern])
                ->orWhereRaw(SqlLike::expression('email'), [$pattern]));
        }
        if ($examId !== '') {
            $query->whereHas('exam', fn ($q) => $q->where('public_id', $examId));
        }
        if ($visibility !== '') {
            $query->where('visibility', $visibility);
        }
        if ($dateFrom !== '') {
            $query->where('submitted_at', '>=', $dateFrom.' 00:00:00');
        }
        if ($dateTo !== '') {
            $query->where('submitted_at', '<=', $dateTo.' 23:59:59');
        }

        return $query;
    }
}
