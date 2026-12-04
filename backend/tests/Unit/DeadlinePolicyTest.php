<?php

use App\Domain\Attempts\DeadlinePolicy;
use App\Enums\AttemptStatus;
use Carbon\CarbonImmutable;

test('deadline policy caps expires_at at available_until when hard_cutoff is enabled', function (): void {
    $policy = new DeadlinePolicy;
    $startedAt = CarbonImmutable::parse('2026-12-05T10:00:00Z');
    $windowEnd = CarbonImmutable::parse('2026-12-05T10:12:00Z');

    $capped = $policy->computeExpiresAt($startedAt, 30, $windowEnd, hardCutoff: true);
    expect($capped->toIso8601ZuluString())->toBe('2026-12-05T10:12:00Z');

    $uncapped = $policy->computeExpiresAt($startedAt, 30, $windowEnd, hardCutoff: false);
    expect($uncapped->toIso8601ZuluString())->toBe('2026-12-05T10:30:00Z');
});

test('deadline policy enforces exact 2-second grace window for answer saves', function (): void {
    $policy = new DeadlinePolicy;
    $expiresAt = CarbonImmutable::parse('2026-12-05T10:30:00Z');

    expect($policy->isAnswerSaveAllowed($expiresAt, $expiresAt))->toBeTrue()
        ->and($policy->isAnswerSaveAllowed($expiresAt->addSeconds(2), $expiresAt))->toBeTrue()
        ->and($policy->isAnswerSaveAllowed($expiresAt->addSeconds(3), $expiresAt))->toBeFalse();
});

test('deadline policy resolves manual before deadline vs overdue/auto-submit timestamps', function (): void {
    $policy = new DeadlinePolicy;
    $expiresAt = CarbonImmutable::parse('2026-12-05T10:30:00Z');

    $earlyManual = $policy->resolveFinalizationOutcome($expiresAt->subSecond(), $expiresAt, true);
    expect($earlyManual['status'])->toBe(AttemptStatus::Submitted)
        ->and($earlyManual['submitted_at']->equalTo($expiresAt->subSecond()))->toBeTrue();

    $exactBoundary = $policy->resolveFinalizationOutcome($expiresAt, $expiresAt, true);
    expect($exactBoundary['status'])->toBe(AttemptStatus::AutoSubmitted)
        ->and($exactBoundary['submitted_at']->equalTo($expiresAt))->toBeTrue();

    $delayedJob = $policy->resolveFinalizationOutcome($expiresAt->addMinutes(5), $expiresAt, false);
    expect($delayedJob['status'])->toBe(AttemptStatus::AutoSubmitted)
        ->and($delayedJob['submitted_at']->equalTo($expiresAt))->toBeTrue();
});
