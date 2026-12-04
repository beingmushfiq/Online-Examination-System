<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Domain\Attempts\AttemptLifecycleService;
use App\Domain\Results\ResultReleaseService;
use App\Http\ApiResponse;
use App\Http\Requests\Admin\ActionReasonRequest;
use App\Http\Resources\Admin\AdminResultResource;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Result;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class AdminResultController
{
    public function __construct(
        private readonly ResultReleaseService $releaseService,
        private readonly AttemptLifecycleService $attemptLifecycleService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $search = is_string($request->query('search')) ? trim($request->query('search')) : '';
        $examId = is_string($request->query('exam_id')) ? trim($request->query('exam_id')) : '';
        $visibility = is_string($request->query('visibility')) ? trim($request->query('visibility')) : '';
        $dateFrom = is_string($request->query('date_from')) ? trim($request->query('date_from')) : '';
        $dateTo = is_string($request->query('date_to')) ? trim($request->query('date_to')) : '';
        $perPage = min(50, max(1, (int) $request->query('per_page', 15)));

        $query = Result::query()->with(['attempt', 'user', 'exam', 'version']);

        if ($search !== '') {
            $query->whereHas('user', fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%"));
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

        $paginator = $query->orderByDesc('submitted_at')->paginate($perPage);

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

    public function show(Request $request, Result $result): JsonResponse
    {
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

    public function examReport(Request $request, Exam $exam): JsonResponse
    {
        $exam->load('currentVersion');
        $version = $exam->currentVersion;

        /** @var object{total_results: int|string, passed_count: int|string|null, avg_score: string|float|null, max_score: string|float|null, min_score: string|float|null, avg_percentage: string|float|null}|null $stats */
        $stats = DB::table('results')
            ->where('exam_id', $exam->id)
            ->selectRaw('COUNT(*) as total_results, AVG(score) as avg_score, MAX(score) as max_score, MIN(score) as min_score, AVG(percentage) as avg_percentage, SUM(CASE WHEN passed = 1 THEN 1 ELSE 0 END) as passed_count')
            ->first();

        return ApiResponse::success([
            'exam' => [
                'id' => $exam->public_id,
                'title' => $version !== null ? $version->title : $exam->slug,
                'total_marks' => $version !== null ? $version->total_marks : '0.00',
            ],
            'summary' => [
                'total_results' => $stats !== null ? (int) $stats->total_results : 0,
                'passed_count' => $stats !== null && $stats->passed_count !== null ? (int) $stats->passed_count : 0,
                'avg_score' => $stats !== null && $stats->avg_score !== null ? round((float) $stats->avg_score, 2) : null,
                'max_score' => $stats !== null && $stats->max_score !== null ? round((float) $stats->max_score, 2) : null,
                'min_score' => $stats !== null && $stats->min_score !== null ? round((float) $stats->min_score, 2) : null,
                'avg_percentage' => $stats !== null && $stats->avg_percentage !== null ? round((float) $stats->avg_percentage, 2) : null,
            ],
        ], 'Examination report retrieved.', request: $request);
    }
}
