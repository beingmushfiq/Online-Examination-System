<?php

namespace App\Jobs;

use App\Domain\Attempts\AttemptFinalizationService;
use App\Enums\FinalizationReason;
use App\Exceptions\DomainException;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Queue\Queueable;

final class FinalizeAttemptAtDeadline implements ShouldQueue
{
    use Queueable;

    public int $tries = 5;

    /**
     * @var list<int>
     */
    public array $backoff = [5, 15, 30, 60];

    public int $timeout = 30;

    public function __construct(
        public readonly int $attemptId,
    ) {}

    public function handle(AttemptFinalizationService $finalizationService): void
    {
        try {
            $finalizationService->finalize($this->attemptId, FinalizationReason::DeadlineJob);
        } catch (ModelNotFoundException) {
            // Attempt no longer exists; do not retry.
        } catch (DomainException $e) {
            if ($e->errorCode === 'ATTEMPT_NOT_DUE') {
                return;
            }
            throw $e;
        }
    }
}
