<?php

namespace App\Domain\Results;

use App\Domain\Audit\AuditLogger;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\ExamStatus;
use App\Enums\ResultReleasePolicy;
use App\Enums\ResultVisibility;
use App\Exceptions\DomainException;
use App\Models\Result;
use App\Models\User;
use App\Notifications\ResultReleasedNotification;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class ResultReleaseService
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    public function release(Result $result, User $actor, string $reason): Result
    {
        return $this->transitionVisibility($result, ResultVisibility::Released, $actor, $reason);
    }

    public function withhold(Result $result, User $actor, string $reason): Result
    {
        return $this->transitionVisibility($result, ResultVisibility::Withheld, $actor, $reason);
    }

    /**
     * Release pending_release results whose exam policy is after_exam_closes and whose exam window has ended.
     */
    public function releaseDueResults(): int
    {
        $now = CarbonImmutable::now('UTC');
        $releasedCount = 0;

        $dueIds = Result::query()
            ->join('exams', 'results.exam_id', '=', 'exams.id')
            ->join('exam_versions', 'results.exam_version_id', '=', 'exam_versions.id')
            ->where('results.visibility', ResultVisibility::PendingRelease->value)
            ->where('exam_versions.result_release_policy', ResultReleasePolicy::AfterExamCloses->value)
            ->where(function ($query) use ($now): void {
                $query->whereIn('exams.status', [ExamStatus::Closed->value, ExamStatus::Archived->value])
                    ->orWhere(function ($sub) use ($now): void {
                        $sub->whereNotNull('exams.available_until')
                            ->where('exams.available_until', '<=', $now);
                    });
            })
            ->pluck('results.id');

        foreach ($dueIds as $resultId) {
            DB::transaction(function () use ($resultId, $now, &$releasedCount): void {
                /** @var Result|null $result */
                $result = Result::query()->whereKey($resultId)->lockForUpdate()->first();
                if ($result === null || $result->visibility !== ResultVisibility::PendingRelease) {
                    return;
                }

                $result->forceFill([
                    'visibility' => ResultVisibility::Released,
                    'released_at' => $now,
                    'visibility_reason' => 'Automatic release after exam window closed',
                ])->save();

                $this->auditLogger->record(
                    AuditAction::ResultReleased,
                    AuditOutcome::Success,
                    actor: null,
                    targetType: 'result',
                    targetPublicId: $result->public_id,
                    reason: 'Automatic release after exam window closed',
                );

                $result->loadMissing(['user', 'exam', 'version']);
                $result->user?->notify(new ResultReleasedNotification($result));

                $releasedCount++;
            });
        }

        return $releasedCount;
    }

    private function transitionVisibility(
        Result $result,
        ResultVisibility $next,
        User $actor,
        string $reason,
    ): Result {
        $trimmed = trim($reason);
        if ($trimmed === '') {
            throw new DomainException('A mandatory reason is required to change result visibility.', 'VALIDATION_FAILED', 422);
        }

        return DB::transaction(function () use ($result, $next, $actor, $trimmed): Result {
            /** @var Result $locked */
            $locked = Result::query()->whereKey($result->id)->lockForUpdate()->firstOrFail();

            if ($locked->visibility === $next) {
                return $locked;
            }

            if (! $locked->visibility->canTransitionTo($next)) {
                throw new DomainException(
                    "Cannot transition result visibility from {$locked->visibility->value} to {$next->value}.",
                    'INVALID_STATE_TRANSITION',
                    409,
                );
            }

            $locked->forceFill([
                'visibility' => $next,
                'released_at' => $next === ResultVisibility::Released ? now('UTC') : $locked->released_at,
                'released_by' => $actor->id,
                'visibility_reason' => mb_substr($trimmed, 0, 500),
            ])->save();

            $this->auditLogger->record(
                $next === ResultVisibility::Released ? AuditAction::ResultReleased : AuditAction::ResultWithheld,
                AuditOutcome::Success,
                actor: $actor,
                targetType: 'result',
                targetPublicId: $locked->public_id,
                reason: $trimmed,
            );

            if ($next === ResultVisibility::Released) {
                $locked->loadMissing(['user', 'exam', 'version']);
                $locked->user?->notify(new ResultReleasedNotification($locked));
            }

            return $locked->fresh() ?? $locked;
        });
    }
}
