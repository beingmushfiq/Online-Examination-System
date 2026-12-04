<?php

namespace App\Http\Controllers\Api\V1\Student;

use App\Domain\Attempts\AnswerService;
use App\Domain\Attempts\AttemptFinalizationService;
use App\Domain\Attempts\AttemptLeaseService;
use App\Domain\Attempts\AttemptStartService;
use App\Enums\FinalizationReason;
use App\Http\ApiResponse;
use App\Http\Requests\Student\AcquireLeaseRequest;
use App\Http\Requests\Student\SaveAnswerRequest;
use App\Http\Requests\Student\SubmitAttemptRequest;
use App\Http\Resources\Student\StudentAttemptResource;
use App\Http\Resources\Student\StudentResultResource;
use App\Models\AttemptQuestion;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

final class StudentAttemptController
{
    public function __construct(
        private readonly AttemptStartService $startService,
        private readonly AttemptLeaseService $leaseService,
        private readonly AnswerService $answerService,
        private readonly AttemptFinalizationService $finalizationService,
    ) {}

    public function start(Request $request, Exam $exam): JsonResponse
    {
        Gate::authorize('startAttempt', $exam);
        /** @var User $student */
        $student = $request->user();

        $outcome = $this->startService->startOrResume($student, $exam);
        $status = $outcome['resumed'] ? 200 : 201;

        return ApiResponse::success(
            [
                'attempt' => (new StudentAttemptResource(
                    $outcome['attempt'],
                    $outcome['lease_token'],
                    $outcome['lease_conflict'],
                ))->resolve($request),
            ],
            $outcome['resumed'] ? 'Resumed active examination attempt.' : 'Examination attempt started.',
            $status,
            request: $request,
        );
    }

    public function show(Request $request, ExamAttempt $attempt): JsonResponse
    {
        Gate::authorize('mutateAsStudent', $attempt);
        $attempt->load(['exam', 'version', 'attemptQuestions.versionQuestion', 'attemptQuestions.answer', 'result']);

        return ApiResponse::success(
            ['attempt' => (new StudentAttemptResource($attempt))->resolve($request)],
            'Attempt retrieved.',
            request: $request,
        );
    }

    public function acquireLease(AcquireLeaseRequest $request, ExamAttempt $attempt): JsonResponse
    {
        Gate::authorize('mutateAsStudent', $attempt);
        $takeover = (bool) $request->validated('takeover', false);
        $lease = $this->leaseService->acquire($attempt, $takeover);

        return ApiResponse::success([
            'lease_token' => $lease['lease_token'],
            'lease_expires_at' => $lease['lease_expires_at']->toIso8601ZuluString(),
        ], 'Interaction lease acquired.', request: $request);
    }

    public function heartbeatLease(Request $request, ExamAttempt $attempt): JsonResponse
    {
        Gate::authorize('mutateAsStudent', $attempt);
        $token = (string) $request->header('X-Attempt-Lease', '');
        $expiresAt = $this->leaseService->heartbeat($attempt, $token);

        return ApiResponse::success([
            'lease_expires_at' => $expiresAt->toIso8601ZuluString(),
        ], 'Lease renewed.', request: $request);
    }

    public function saveAnswer(
        SaveAnswerRequest $request,
        ExamAttempt $attempt,
        AttemptQuestion $attemptQuestion,
    ): JsonResponse {
        Gate::authorize('mutateAsStudent', $attempt);

        $selected = $request->validated('selected_option');
        $baseRevision = (int) $request->validated('base_revision');
        $leaseToken = $request->header('X-Attempt-Lease');

        $answer = $this->answerService->saveAnswer(
            $attempt,
            $attemptQuestion,
            is_string($selected) ? $selected : null,
            $baseRevision,
            is_string($leaseToken) ? $leaseToken : null,
        );

        return ApiResponse::success([
            'question_id' => $attemptQuestion->public_id,
            'selected_option' => $answer->selected_option,
            'revision' => $answer->revision,
            'answered_at' => $answer->answered_at?->toIso8601ZuluString(),
        ], 'Answer saved.', request: $request);
    }

    public function submit(SubmitAttemptRequest $request, ExamAttempt $attempt): JsonResponse
    {
        Gate::authorize('mutateAsStudent', $attempt);
        /** @var User $student */
        $student = $request->user();

        $trigger = $request->validated('trigger');
        $reason = $trigger === FinalizationReason::ClientTimer->value
            ? FinalizationReason::ClientTimer
            : FinalizationReason::Manual;

        $result = $this->finalizationService->finalize($attempt->id, $reason, $student);
        $result->load(['attempt.attemptQuestions.versionQuestion', 'attempt.attemptQuestions.answer', 'exam', 'version']);

        return ApiResponse::success(
            ['result' => (new StudentResultResource($result, includeBreakdown: true))->resolve($request)],
            'Examination finalized.',
            request: $request,
        );
    }
}
