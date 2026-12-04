<?php

namespace App\Domain\Attempts;

use App\Enums\AttemptStatus;
use Carbon\CarbonImmutable;

final class DeadlinePolicy
{
    public const SAVE_NETWORK_GRACE_SECONDS = 2;

    public function computeExpiresAt(
        CarbonImmutable $startedAt,
        int $durationMinutes,
        ?CarbonImmutable $availableUntil,
        bool $hardCutoff,
    ): CarbonImmutable {
        $rawDeadline = $startedAt->addMinutes($durationMinutes);

        if ($hardCutoff && $availableUntil !== null && $availableUntil->lessThan($rawDeadline)) {
            return $availableUntil;
        }

        return $rawDeadline;
    }

    public function isAnswerSaveAllowed(
        CarbonImmutable $now,
        CarbonImmutable $expiresAt,
        int $graceSeconds = self::SAVE_NETWORK_GRACE_SECONDS,
    ): bool {
        return $now->lessThanOrEqualTo($expiresAt->addSeconds($graceSeconds));
    }

    /**
     * Manual submissions before expires_at record actual server submission time;
     * overdue or automatic submissions record the stored expires_at deadline.
     *
     * @return array{status: AttemptStatus, submitted_at: CarbonImmutable}
     */
    public function resolveFinalizationOutcome(
        CarbonImmutable $now,
        CarbonImmutable $expiresAt,
        bool $isManualActorSubmit,
    ): array {
        if ($isManualActorSubmit && $now->lessThan($expiresAt)) {
            return [
                'status' => AttemptStatus::Submitted,
                'submitted_at' => $now,
            ];
        }

        return [
            'status' => AttemptStatus::AutoSubmitted,
            'submitted_at' => $expiresAt,
        ];
    }
}
