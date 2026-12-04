<?php

namespace App\Domain\Attempts;

use App\Domain\Audit\AuditLogger;
use App\Enums\AttemptStatus;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Exceptions\DomainException;
use App\Models\ExamAttempt;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class AttemptLifecycleService
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    public function voidAttempt(ExamAttempt $attempt, ?User $actor, string $reason): ExamAttempt
    {
        $trimmedReason = trim($reason);
        if ($trimmedReason === '') {
            throw new DomainException('A mandatory reason is required to void an attempt.', 'VALIDATION_FAILED', 422);
        }

        return DB::transaction(function () use ($attempt, $actor, $trimmedReason): ExamAttempt {
            /** @var ExamAttempt $locked */
            $locked = ExamAttempt::query()->whereKey($attempt->id)->lockForUpdate()->firstOrFail();

            if ($locked->status === AttemptStatus::Voided) {
                return $locked;
            }

            if ($locked->status !== AttemptStatus::InProgress) {
                throw new DomainException(
                    'Only in-progress attempts can be voided.',
                    'INVALID_STATE_TRANSITION',
                    409,
                );
            }

            $locked->forceFill([
                'status' => AttemptStatus::Voided,
                'active_key' => null,
                'lease_token_hash' => null,
                'lease_expires_at' => null,
                'void_reason' => mb_substr($trimmedReason, 0, 500),
                'voided_by' => $actor?->id,
                'voided_at' => now('UTC'),
            ])->save();

            $this->auditLogger->record(
                AuditAction::AttemptVoided,
                AuditOutcome::Success,
                actor: $actor,
                targetType: 'exam_attempt',
                targetPublicId: $locked->public_id,
                reason: $trimmedReason,
            );

            return $locked->fresh() ?? $locked;
        });
    }
}
