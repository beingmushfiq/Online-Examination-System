<?php

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->beforeEach(function (): void {
        Cache::flush();
    })
    ->in(
        'Feature/Account',
        'Feature/Admin',
        'Feature/Auth',
        'Feature/Security',
        'Feature/Student',
    );

pest()->extend(TestCase::class)
    ->beforeEach(function (): void {
        Cache::flush();
    })
    ->in('Feature/Integration');

pest()->extend(TestCase::class)->in('Unit');

/**
 * Standard headers simulating first-party React SPA stateful requests.
 *
 * @return array<string, string>
 */
function spaHeaders(): array
{
    return [
        'Origin' => 'http://localhost:5173',
        'Referer' => 'http://localhost:5173/',
        'Accept' => 'application/json',
    ];
}
