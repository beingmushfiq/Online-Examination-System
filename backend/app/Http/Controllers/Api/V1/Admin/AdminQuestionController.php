<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Domain\Questions\QuestionCsvService;
use App\Domain\Questions\QuestionService;
use App\Domain\Support\SqlLike;
use App\Http\ApiResponse;
use App\Http\Requests\Admin\FilterQuestionsRequest;
use App\Http\Requests\Admin\ImportQuestionsCsvRequest;
use App\Http\Requests\Admin\StoreQuestionRequest;
use App\Http\Requests\Admin\UpdateQuestionRequest;
use App\Http\Resources\Admin\AdminQuestionResource;
use App\Models\Question;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

final class AdminQuestionController
{
    public function __construct(
        private readonly QuestionService $questionService,
        private readonly QuestionCsvService $csvService,
    ) {}

    public function index(FilterQuestionsRequest $request): JsonResponse
    {
        Gate::authorize('manageAny', Question::class);

        $perPage = $request->perPage(15, 50);
        $paginator = $this->filteredQuery($request)->orderByDesc('created_at')->paginate($perPage);

        return ApiResponse::success(
            ['questions' => AdminQuestionResource::collection($paginator->items())->resolve($request)],
            'Questions retrieved.',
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

    public function store(StoreQuestionRequest $request): JsonResponse
    {
        Gate::authorize('manageAny', Question::class);

        /** @var User $actor */
        $actor = $request->user();
        $validated = $request->validated();
        $category = $this->questionService->resolveCategoryByPublicId((string) $validated['category_id']);
        $validated['category_id'] = $category->id;

        $question = $this->questionService->create($validated, $actor);

        return ApiResponse::success(
            ['question' => (new AdminQuestionResource($question))->resolve($request)],
            'Question created.',
            201,
            request: $request,
        );
    }

    public function show(Request $request, Question $question): JsonResponse
    {
        Gate::authorize('manage', $question);

        $question->load('category');

        return ApiResponse::success(
            ['question' => (new AdminQuestionResource($question))->resolve($request)],
            'Question retrieved.',
            request: $request,
        );
    }

    public function update(UpdateQuestionRequest $request, Question $question): JsonResponse
    {
        Gate::authorize('manage', $question);

        /** @var User $actor */
        $actor = $request->user();
        $validated = $request->validated();

        if (isset($validated['category_id'])) {
            $category = $this->questionService->resolveCategoryByPublicId((string) $validated['category_id']);
            $validated['category_id'] = $category->id;
        }

        $updated = $this->questionService->update($question, $validated, $actor);

        return ApiResponse::success(
            ['question' => (new AdminQuestionResource($updated))->resolve($request)],
            'Question updated.',
            request: $request,
        );
    }

    public function destroy(Request $request, Question $question): JsonResponse
    {
        Gate::authorize('manage', $question);

        /** @var User $actor */
        $actor = $request->user();
        $this->questionService->deleteOrReject($question, $actor);

        return ApiResponse::success(null, 'Question deleted.', request: $request);
    }

    public function archive(Request $request, Question $question): JsonResponse
    {
        Gate::authorize('manage', $question);

        /** @var User $actor */
        $actor = $request->user();
        $archived = $this->questionService->archive($question, $actor);

        return ApiResponse::success(
            ['question' => (new AdminQuestionResource($archived))->resolve($request)],
            'Question archived.',
            request: $request,
        );
    }

    public function restore(Request $request, Question $question): JsonResponse
    {
        Gate::authorize('manage', $question);

        /** @var User $actor */
        $actor = $request->user();
        $restored = $this->questionService->restore($question, $actor);

        return ApiResponse::success(
            ['question' => (new AdminQuestionResource($restored))->resolve($request)],
            'Question restored.',
            request: $request,
        );
    }

    public function importCsv(ImportQuestionsCsvRequest $request): JsonResponse
    {
        Gate::authorize('manageAny', Question::class);

        /** @var User $actor */
        $actor = $request->user();
        $dryRun = $request->isDryRun();
        $csvContent = $request->resolveCsvContent();

        $report = $this->csvService->import($csvContent, $actor, $dryRun);

        return ApiResponse::success(
            $report,
            $dryRun ? 'CSV dry-run validation complete.' : 'Questions imported successfully.',
            $dryRun ? 200 : 201,
            request: $request,
        );
    }

    public function exportCsv(FilterQuestionsRequest $request): Response
    {
        Gate::authorize('manageAny', Question::class);

        /** @var User $actor */
        $actor = $request->user();
        $questions = $this->filteredQuery($request)
            ->orderByDesc('created_at')
            ->limit(2000)
            ->get();

        $csv = $this->csvService->encodeQuestionsCsv($questions, $actor);

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="question-bank.csv"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * @return Builder<Question>
     */
    private function filteredQuery(FilterQuestionsRequest $request): Builder
    {
        $search = $request->searchTerm();
        $categoryPublicId = $request->trimmedString('category_id');
        $difficulty = $request->trimmedString('difficulty');
        $status = $request->trimmedString('status');

        $query = Question::query()->with('category');

        if ($search !== '') {
            $pattern = SqlLike::containsPattern($search);
            $query->where(function (Builder $q) use ($pattern): void {
                $q->whereRaw(SqlLike::expression('question_text'), [$pattern])
                    ->orWhereRaw(SqlLike::expression('option_a'), [$pattern])
                    ->orWhereRaw(SqlLike::expression('option_b'), [$pattern])
                    ->orWhereRaw(SqlLike::expression('option_c'), [$pattern])
                    ->orWhereRaw(SqlLike::expression('option_d'), [$pattern]);
            });
        }
        if ($categoryPublicId !== '') {
            $query->whereHas('category', fn ($q) => $q->where('public_id', $categoryPublicId));
        }
        if ($difficulty !== '') {
            $query->where('difficulty', $difficulty);
        }
        if ($status !== '') {
            $query->where('status', $status);
        }

        return $query;
    }
}
