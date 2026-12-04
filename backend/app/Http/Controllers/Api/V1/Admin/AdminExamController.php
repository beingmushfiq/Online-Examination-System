<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Domain\Exams\ExamDraftService;
use App\Domain\Exams\ExamLifecycleService;
use App\Domain\Exams\ExamPublicationService;
use App\Http\ApiResponse;
use App\Http\Requests\Admin\StoreExamRequest;
use App\Http\Requests\Admin\UpdateExamDraftRequest;
use App\Http\Requests\Admin\UpdateExamOperationalRequest;
use App\Http\Resources\Admin\AdminExamResource;
use App\Http\Resources\Admin\AdminExamVersionResource;
use App\Models\Exam;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class AdminExamController
{
    public function __construct(
        private readonly ExamDraftService $draftService,
        private readonly ExamPublicationService $publicationService,
        private readonly ExamLifecycleService $lifecycleService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $search = is_string($request->query('search')) ? trim($request->query('search')) : '';
        $perPage = min(50, max(1, (int) $request->query('per_page', 15)));

        $query = Exam::query()->with('currentVersion')->withCount('attempts');

        if ($status !== '') {
            $query->where('status', $status);
        }
        if ($search !== '') {
            $query->whereHas('versions', fn ($q) => $q->where('title', 'like', "%{$search}%"));
        }

        $paginator = $query->orderByDesc('created_at')->paginate($perPage);

        return ApiResponse::success(
            ['exams' => AdminExamResource::collection($paginator->items())->resolve($request)],
            'Examinations retrieved.',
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

    public function store(StoreExamRequest $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $exam = $this->draftService->createExam($request->validated(), $actor);

        return ApiResponse::success(
            ['exam' => (new AdminExamResource($exam))->resolve($request)],
            'Examination draft created.',
            201,
            request: $request,
        );
    }

    public function show(Request $request, Exam $exam): JsonResponse
    {
        $exam->load(['currentVersion.versionQuestions.question.category', 'versions.versionQuestions.question.category'])
            ->loadCount('attempts');

        return ApiResponse::success(
            ['exam' => (new AdminExamResource($exam))->resolve($request)],
            'Examination retrieved.',
            request: $request,
        );
    }

    public function updateOperational(UpdateExamOperationalRequest $request, Exam $exam): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->lifecycleService->updateOperationalSettings($exam, $request->validated(), $actor);

        return ApiResponse::success(
            ['exam' => (new AdminExamResource($updated))->resolve($request)],
            'Examination settings updated.',
            request: $request,
        );
    }

    public function getDraft(Request $request, Exam $exam): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $draft = $this->draftService->getOrCreateDraft($exam, $actor);

        return ApiResponse::success(
            ['draft' => (new AdminExamVersionResource($draft))->resolve($request)],
            'Examination draft retrieved.',
            request: $request,
        );
    }

    public function updateDraft(UpdateExamDraftRequest $request, Exam $exam): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $draft = $this->draftService->updateDraft($exam, $request->validated(), $actor);

        return ApiResponse::success(
            ['draft' => (new AdminExamVersionResource($draft))->resolve($request)],
            'Examination draft updated.',
            request: $request,
        );
    }

    public function publish(Request $request, Exam $exam): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $published = $this->publicationService->publish($exam, $actor);

        return ApiResponse::success(
            ['exam' => (new AdminExamResource($published))->resolve($request)],
            'Examination published.',
            request: $request,
        );
    }

    public function close(Request $request, Exam $exam): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $closed = $this->lifecycleService->close($exam, $actor);

        return ApiResponse::success(
            ['exam' => (new AdminExamResource($closed))->resolve($request)],
            'Examination closed.',
            request: $request,
        );
    }

    public function reopen(Request $request, Exam $exam): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $reopened = $this->lifecycleService->reopen($exam, $actor);

        return ApiResponse::success(
            ['exam' => (new AdminExamResource($reopened))->resolve($request)],
            'Examination reopened.',
            request: $request,
        );
    }

    public function archive(Request $request, Exam $exam): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $archived = $this->lifecycleService->archive($exam, $actor);

        return ApiResponse::success(
            ['exam' => (new AdminExamResource($archived))->resolve($request)],
            'Examination archived.',
            request: $request,
        );
    }

    public function versions(Request $request, Exam $exam): JsonResponse
    {
        $versions = $exam->versions()->with('versionQuestions.question.category')->get();

        return ApiResponse::success(
            ['versions' => AdminExamVersionResource::collection($versions)->resolve($request)],
            'Examination versions retrieved.',
            request: $request,
        );
    }
}
