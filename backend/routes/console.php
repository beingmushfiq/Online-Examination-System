<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('attempts:reconcile-overdue')
    ->everyMinute()
    ->withoutOverlapping(2);

Schedule::command('results:release-due')
    ->everyMinute()
    ->withoutOverlapping(2);
