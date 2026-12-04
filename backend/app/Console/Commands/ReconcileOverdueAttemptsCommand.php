<?php

namespace App\Console\Commands;

use App\Domain\Attempts\AttemptFinalizationService;
use App\Enums\AttemptStatus;
use App\Enums\FinalizationReason;
use App\Models\ExamAttempt;
use Illuminate\Console\Command;

final class ReconcileOverdueAttemptsCommand extends Command
{
    protected $signature = 'attempts:reconcile-overdue';

    protected $description = 'Finalize any overdue in-progress examination attempts whose deadline job was delayed or missed.';

    public function handle(AttemptFinalizationService $finalizationService): int
    {
        $now = now('UTC');
        $count = 0;

        $overdueIds = ExamAttempt::query()
            ->where('status', AttemptStatus::InProgress->value)
            ->where('expires_at', '<=', $now)
            ->orderBy('expires_at')
            ->limit(250)
            ->pluck('id');

        foreach ($overdueIds as $attemptId) {
            $finalizationService->finalize((int) $attemptId, FinalizationReason::Reconciliation);
            $count++;
        }

        $this->info("Reconciled {$count} overdue attempt(s).");

        return self::SUCCESS;
    }
}
