<?php

namespace App\Domain\Accounts;

use App\Domain\Attempts\AttemptLifecycleService;
use App\Domain\Audit\AuditLogger;
use App\Enums\AccountStatus;
use App\Enums\AttemptStatus;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Exceptions\DomainException;
use App\Models\ExamAttempt;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class AccountStatusService
{
    public function __construct(
        private readonly AttemptLifecycleService $attemptLifecycleService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function suspend(User $target, User $actor, string $reason): User
    {
        return $this->transition($target, AccountStatus::Suspended, $actor, $reason, voidAttempts: true);
    }

    public function reactivate(User $target, User $actor, string $reason): User
    {
        return $this->transition($target, AccountStatus::Active, $actor, $reason, voidAttempts: false);
    }

    public function deactivate(User $target, User $actor, string $reason): User
    {
        return $this->transition($target, AccountStatus::Deactivated, $actor, $reason, voidAttempts: true);
    }

    private function transition(
        User $target,
        AccountStatus $nextStatus,
        User $actor,
        string $reason,
        bool $voidAttempts,
    ): User {
        if ($target->id === $actor->id) {
            throw new DomainException('You cannot change your own account status.', 'INVALID_STATE_TRANSITION', 409);
        }

        if ($target->isAdmin()) {
            throw new DomainException('Use CLI governance for administrator account transitions.', 'FORBIDDEN', 403);
        }

        $trimmedReason = trim($reason);
        if ($trimmedReason === '') {
            throw new DomainException('A reason is required for account status transitions.', 'VALIDATION_FAILED', 422);
        }

        return DB::transaction(function () use ($target, $nextStatus, $actor, $trimmedReason, $voidAttempts): User {
            /** @var User $locked */
            $locked = User::query()->whereKey($target->id)->lockForUpdate()->firstOrFail();

            if (! $locked->status->canTransitionTo($nextStatus)) {
                throw new DomainException(
                    "Cannot transition account from {$locked->status->value} to {$nextStatus->value}.",
                    'INVALID_STATE_TRANSITION',
                    409,
                );
            }

            $previousStatus = $locked->status;

            $locked->forceFill([
                'status' => $nextStatus,
                'status_reason' => mb_substr($trimmedReason, 0, 500),
                'status_changed_at' => now('UTC'),
                'status_changed_by' => $actor->id,
            ])->save();

            if ($voidAttempts) {
                DB::table((string) config('session.table', 'sessions'))
                    ->where('user_id', $locked->id)
                    ->delete();

                $activeAttempts = ExamAttempt::query()
                    ->where('user_id', $locked->id)
                    ->where('status', AttemptStatus::InProgress->value)
                    ->get();

                $voidReason = $nextStatus === AccountStatus::Suspended
                    ? 'account_suspended'
                    : 'account_deactivated';

                foreach ($activeAttempts as $attempt) {
                    $this->attemptLifecycleService->voidAttempt($attempt, $actor, $voidReason);
                }
            }

            $this->auditLogger->record(
                AuditAction::AccountStatusChanged,
                AuditOutcome::Success,
                actor: $actor,
                targetType: 'user',
                targetPublicId: $locked->public_id,
                reason: $trimmedReason,
                metadata: [
                    'from' => $previousStatus->value,
                    'to' => $nextStatus->value,
                ],
            );

            return $locked->fresh() ?? $locked;
        });
    }
}
