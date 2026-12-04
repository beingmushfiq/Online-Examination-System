<?php

namespace App\Domain\Attempts;

use App\Enums\AttemptStatus;
use App\Exceptions\DomainException;
use App\Models\ExamAttempt;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class AttemptLeaseService
{
    /**
     * Acquire (or take over) the active-tab interaction lease for an in-progress attempt.
     *
     * @return array{lease_token: string, lease_expires_at: CarbonImmutable}
     */
    public function acquire(ExamAttempt $attempt, bool $takeover = false): array
    {
        return DB::transaction(function () use ($attempt, $takeover): array {
            /** @var ExamAttempt $locked */
            $locked = ExamAttempt::query()->whereKey($attempt->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== AttemptStatus::InProgress) {
                throw new DomainException('Attempt is already finalized.', 'ATTEMPT_FINALIZED', 409);
            }

            $now = CarbonImmutable::now('UTC');
            if ($now->greaterThanOrEqualTo($locked->expires_at->toImmutable())) {
                throw new DomainException('Examination time has expired.', 'ATTEMPT_EXPIRED', 409);
            }

            $activeElsewhere = $locked->lease_token_hash !== null
                && $locked->lease_expires_at !== null
                && $locked->lease_expires_at->toImmutable()->greaterThan($now);

            if ($activeElsewhere && ! $takeover) {
                throw new DomainException(
                    'This examination is currently open in another tab or device.',
                    'LEASE_HELD',
                    409,
                );
            }

            $plain = Str::random(48);
            $expiresAt = $now->addSeconds(AttemptStartService::LEASE_TTL_SECONDS);

            $locked->forceFill([
                'lease_token_hash' => hash('sha256', $plain),
                'lease_expires_at' => $expiresAt,
            ])->save();

            return [
                'lease_token' => $plain,
                'lease_expires_at' => $expiresAt,
            ];
        });
    }

    /**
     * Refresh heartbeat for the current lease holder.
     */
    public function heartbeat(ExamAttempt $attempt, string $plainToken): CarbonImmutable
    {
        return DB::transaction(function () use ($attempt, $plainToken): CarbonImmutable {
            /** @var ExamAttempt $locked */
            $locked = ExamAttempt::query()->whereKey($attempt->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== AttemptStatus::InProgress) {
                throw new DomainException('Attempt is already finalized.', 'ATTEMPT_FINALIZED', 409);
            }

            $this->assertValidLease($locked, $plainToken);

            $expiresAt = CarbonImmutable::now('UTC')->addSeconds(AttemptStartService::LEASE_TTL_SECONDS);
            $locked->forceFill(['lease_expires_at' => $expiresAt])->save();

            return $expiresAt;
        });
    }

    public function assertValidLease(ExamAttempt $attempt, ?string $plainToken): void
    {
        if ($plainToken === null || $plainToken === '' || $attempt->lease_token_hash === null) {
            throw new DomainException(
                'Active interaction lease is missing or was taken over by another tab.',
                'LEASE_LOST',
                409,
            );
        }

        if (! hash_equals($attempt->lease_token_hash, hash('sha256', $plainToken))) {
            throw new DomainException(
                'This attempt was taken over in another tab or device.',
                'LEASE_LOST',
                409,
            );
        }
    }
}
