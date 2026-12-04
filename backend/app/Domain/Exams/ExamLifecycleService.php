<?php

namespace App\Domain\Exams;

use App\Domain\Audit\AuditLogger;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\ExamStatus;
use App\Exceptions\DomainException;
use App\Models\Exam;
use App\Models\User;
use Illuminate\Support\Carbon;

final class ExamLifecycleService
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Update operational availability settings on exams (never alters active attempts' stored expires_at).
     *
     * @param  array<string, mixed>  $data
     */
    public function updateOperationalSettings(Exam $exam, array $data, User $actor): Exam
    {
        if ($exam->status === ExamStatus::Archived) {
            throw new DomainException('Archived examinations cannot be modified.', 'INVALID_STATE_TRANSITION', 409);
        }

        $from = array_key_exists('available_from', $data)
            ? ($data['available_from'] !== null ? Carbon::parse((string) $data['available_from'], 'UTC') : null)
            : $exam->available_from;

        $until = array_key_exists('available_until', $data)
            ? ($data['available_until'] !== null ? Carbon::parse((string) $data['available_until'], 'UTC') : null)
            : $exam->available_until;

        if ($from !== null && $until !== null && $from->gte($until)) {
            throw new DomainException('available_from must be earlier than available_until.', 'VALIDATION_FAILED', 422);
        }

        $exam->fill([
            'available_from' => $from,
            'available_until' => $until,
            'hard_cutoff' => array_key_exists('hard_cutoff', $data) ? (bool) $data['hard_cutoff'] : $exam->hard_cutoff,
            'max_attempts' => array_key_exists('max_attempts', $data) ? (int) $data['max_attempts'] : $exam->max_attempts,
        ]);
        $exam->save();

        $this->auditLogger->record(
            AuditAction::ExamOperationalUpdated,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'exam',
            targetPublicId: $exam->public_id,
            metadata: [
                'max_attempts' => $exam->max_attempts,
                'hard_cutoff' => $exam->hard_cutoff,
            ],
        );

        return $exam->fresh(['currentVersion']) ?? $exam;
    }

    public function close(Exam $exam, User $actor): Exam
    {
        if ($exam->status !== ExamStatus::Published) {
            throw new DomainException('Only published examinations can be closed.', 'INVALID_STATE_TRANSITION', 409);
        }

        $exam->forceFill([
            'status' => ExamStatus::Closed,
            'closed_at' => now('UTC'),
        ])->save();

        $this->auditLogger->record(
            AuditAction::ExamClosed,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'exam',
            targetPublicId: $exam->public_id,
        );

        return $exam->fresh(['currentVersion']) ?? $exam;
    }

    public function reopen(Exam $exam, User $actor): Exam
    {
        if ($exam->status !== ExamStatus::Closed) {
            throw new DomainException('Only closed examinations can be reopened.', 'INVALID_STATE_TRANSITION', 409);
        }

        $exam->forceFill([
            'status' => ExamStatus::Published,
            'closed_at' => null,
        ])->save();

        $this->auditLogger->record(
            AuditAction::ExamReopened,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'exam',
            targetPublicId: $exam->public_id,
        );

        return $exam->fresh(['currentVersion']) ?? $exam;
    }

    public function archive(Exam $exam, User $actor): Exam
    {
        if ($exam->status === ExamStatus::Archived) {
            return $exam;
        }
        if ($exam->status === ExamStatus::Draft) {
            // Allow archiving unpublished drafts? Only if no attempts exist, or disallow? Per state machine Published/Closed -> Archived,
            // but deleting an unused draft or archiving draft cleanly: let's check if attempts exist.
            if ($exam->attempts()->exists()) {
                throw new DomainException('Cannot archive draft with existing attempts.', 'INVALID_STATE_TRANSITION', 409);
            }
        }

        $exam->forceFill([
            'status' => ExamStatus::Archived,
            'archived_at' => now('UTC'),
        ])->save();

        $this->auditLogger->record(
            AuditAction::ExamArchived,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'exam',
            targetPublicId: $exam->public_id,
        );

        return $exam->fresh(['currentVersion']) ?? $exam;
    }
}
