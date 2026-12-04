<?php

namespace App\Console\Commands;

use App\Domain\Results\ResultReleaseService;
use Illuminate\Console\Command;

final class ReleaseDueResultsCommand extends Command
{
    protected $signature = 'results:release-due';

    protected $description = 'Release pending results whose examination availability window has ended.';

    public function handle(ResultReleaseService $releaseService): int
    {
        $count = $releaseService->releaseDueResults();
        $this->info("Released {$count} due result(s).");

        return self::SUCCESS;
    }
}
