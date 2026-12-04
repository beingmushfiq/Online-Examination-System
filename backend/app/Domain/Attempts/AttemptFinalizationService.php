<?php

namespace App\Domain\Attempts;

use App\Domain\Audit\AuditLogger;
use App\Domain\Scoring\ScoreCalculator;
use App\Enums\AttemptStatus;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\FinalizationReason;
use App\Enums\ResultReleasePolicy;
use App\Enums\ResultVisibility;
use App\Exceptions\DomainException;
use App\Models\AttemptAnswer;
use App\Models\AttemptQuestion;
use App\Models\ExamAttempt;
use App\Models\ExamVersion;
use App\Models\Result;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class AttemptFinalizationService
{
    public function __construct(
        private readonly ScoreCalculator $scoreCalculator,
        private readonly DeadlinePolicy $deadlinePolicy,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Single transactional, row-locked, idempotent path to finalize an examination attempt.
     */
    public function finalize(
        int $attemptId,
        FinalizationReason $reason,
        ?User $actor = null,
    ): Result {
        return DB::transaction(function () use ($attemptId, $reason, $actor): Result {
            /** @var ExamAttempt $attempt */
            $attempt = ExamAttempt::query()->whereKey($attemptId)->lockForUpdate()->firstOrFail();

            if ($actor !== null && $attempt->user_id !== $actor->id) {
                throw new DomainException(
                    'You do not have permission to submit this attempt.',
                    'FORBIDDEN',
                    403,
                );
            }

            if ($attempt->status === AttemptStatus::Voided) {
                throw new DomainException(
                    'This examination attempt has been voided and cannot be scored.',
                    'ATTEMPT_FINALIZED',
                    409,
                );
            }

            // Idempotent return if already finalized (concurrent submit / delayed job / retry).
            if ($attempt->status === AttemptStatus::Submitted || $attempt->status === AttemptStatus::AutoSubmitted) {
                return Result::query()->where('attempt_id', $attempt->id)->firstOrFail();
            }

            $now = CarbonImmutable::now('UTC');

            if (
                in_array($reason, [FinalizationReason::DeadlineJob, FinalizationReason::Reconciliation], true)
                && $now->lessThan($attempt->expires_at->toImmutable())
            ) {
                throw new DomainException(
                    'Attempt deadline has not been reached yet.',
                    'ATTEMPT_NOT_DUE',
                    409,
                );
            }

            $outcome = $this->deadlinePolicy->resolveFinalizationOutcome(
                $now,
                $attempt->expires_at->toImmutable(),
                $reason === FinalizationReason::Manual,
            );

            /** @var ExamVersion $version */
            $version = ExamVersion::query()->findOrFail($attempt->exam_version_id);

            $attemptQuestions = AttemptQuestion::query()
                ->with(['versionQuestion', 'answer'])
                ->where('attempt_id', $attempt->id)
                ->orderBy('position')
                ->get();

            $evalItems = [];
            /** @var array<int, AttemptAnswer> $answersByQuestionId */
            $answersByQuestionId = [];

            foreach ($attemptQuestions as $aq) {
                $vq = $aq->versionQuestion;
                $ans = $aq->answer;
                if ($ans !== null) {
                    $answersByQuestionId[$aq->id] = $ans;
                }

                $evalItems[] = [
                    'key' => $aq->id,
                    'correct_answer' => (string) $vq->correct_answer_snapshot,
                    'selected_option' => $ans?->selected_option,
                    'marks' => (string) $vq->marks,
                    'negative_marks' => (string) $vq->negative_marks,
                ];
            }

            $scored = $this->scoreCalculator->evaluate(
                $evalItems,
                $version->pass_marks,
                $version->negative_marking_enabled,
                $version->score_floor_zero,
            );

            foreach ($scored['evaluations'] as $eval) {
                $aqId = (int) $eval['key'];
                if (isset($answersByQuestionId[$aqId])) {
                    $answersByQuestionId[$aqId]->forceFill([
                        'is_correct' => $eval['is_correct'],
                        'marks_awarded' => $eval['marks_awarded'],
                    ])->save();
                }
            }

            $initialVisibility = $version->result_release_policy === ResultReleasePolicy::Immediate
                ? ResultVisibility::Released
                : ResultVisibility::PendingRelease;

            $result = new Result;
            $result->forceFill([
                'attempt_id' => $attempt->id,
                'user_id' => $attempt->user_id,
                'exam_id' => $attempt->exam_id,
                'exam_version_id' => $attempt->exam_version_id,
                'score' => $scored['score'],
                'total_marks' => $scored['total_marks'],
                'percentage' => $scored['percentage'],
                'passed' => $scored['passed'],
                'correct_count' => $scored['correct_count'],
                'incorrect_count' => $scored['incorrect_count'],
                'unanswered_count' => $scored['unanswered_count'],
                'submitted_at' => $outcome['submitted_at'],
                'visibility' => $initialVisibility,
                'released_at' => $initialVisibility === ResultVisibility::Released ? $now : null,
            ])->save();

            $attempt->forceFill([
                'status' => $outcome['status'],
                'submitted_at' => $outcome['submitted_at'],
                'finalized_at' => $now,
                'finalization_reason' => $reason,
                'active_key' => null,
                'lease_token_hash' => null,
                'lease_expires_at' => null,
            ])->save();

            $this->auditLogger->record(
                $outcome['status'] === AttemptStatus::Submitted
                    ? AuditAction::AttemptSubmitted
                    : AuditAction::AttemptAutoSubmitted,
                AuditOutcome::Success,
                actor: $actor,
                targetType: 'exam_attempt',
                targetPublicId: $attempt->public_id,
                metadata: [
                    'reason' => $reason->value,
                    'score' => $result->score,
                    'total_marks' => $result->total_marks,
                ],
            );

            $this->auditLogger->record(
                AuditAction::ResultCreated,
                AuditOutcome::Success,
                actor: $actor,
                targetType: 'result',
                targetPublicId: $result->public_id,
                metadata: ['visibility' => $initialVisibility->value],
            );

            return $result;
        });
    }
}
