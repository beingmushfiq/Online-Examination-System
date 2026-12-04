<?php

use App\Domain\Exams\ExamAvailability;
use App\Domain\Results\ResultVisibilityService;
use App\Enums\ExamStatus;
use App\Enums\ResultVisibility;
use App\Models\Exam;
use App\Models\ExamVersion;
use App\Models\Result;
use Carbon\CarbonImmutable;

test('exam availability distinguishes publication status from availability window boundaries', function (): void {
    $availability = new ExamAvailability;
    $now = CarbonImmutable::parse('2026-12-05T12:00:00Z');

    $exam = new Exam;
    $exam->status = ExamStatus::Draft;
    expect($availability->resolveState($exam, $now))->toBe('draft')
        ->and($availability->canStart($exam, $now))->toBeFalse();

    $exam->status = ExamStatus::Published;
    $exam->current_version_id = 1;
    $exam->available_from = $now->addMinute();
    $exam->available_until = $now->addHour();
    expect($availability->resolveState($exam, $now))->toBe('scheduled')
        ->and($availability->canStart($exam, $now))->toBeFalse();

    // At exact available_from -> available
    expect($availability->resolveState($exam, $now->addMinute()))->toBe('available')
        ->and($availability->canStart($exam, $now->addMinute()))->toBeTrue();

    // At exact available_until -> window_ended
    expect($availability->resolveState($exam, $now->addHour()))->toBe('window_ended')
        ->and($availability->canStart($exam, $now->addHour()))->toBeFalse();

    $exam->status = ExamStatus::Closed;
    expect($availability->resolveState($exam, $now))->toBe('closed')
        ->and($availability->hasWindowEnded($exam, $now))->toBeTrue();

    $exam->status = ExamStatus::Archived;
    expect($availability->resolveState($exam, $now))->toBe('archived')
        ->and($availability->hasWindowEnded($exam, $now))->toBeTrue();
});

test('result visibility requires released status, show_correct_answers flag, and closed window for answer keys', function (): void {
    $service = new ResultVisibilityService(new ExamAvailability);
    $now = CarbonImmutable::parse('2026-12-05T12:00:00Z');

    $exam = new Exam;
    $exam->status = ExamStatus::Published;
    $exam->available_until = $now->addHour();

    $version = new ExamVersion;
    $version->show_score_after_submission = true;
    $version->show_correct_answers = true;

    $result = new Result;
    $result->visibility = ResultVisibility::PendingRelease;

    expect($service->canViewScore($result, $version))->toBeFalse()
        ->and($service->canViewAnswerKey($result, $exam, $version, $now))->toBeFalse();

    // Released while exam window still open -> score visible, answer keys still hidden
    $result->visibility = ResultVisibility::Released;
    expect($service->canViewScore($result, $version))->toBeTrue()
        ->and($service->canViewAnswerKey($result, $exam, $version, $now))->toBeFalse();

    // Window ended -> answer keys visible
    expect($service->canViewAnswerKey($result, $exam, $version, $now->addHour()))->toBeTrue();

    // Withheld -> both hidden
    $result->visibility = ResultVisibility::Withheld;
    expect($service->canViewScore($result, $version))->toBeFalse()
        ->and($service->canViewAnswerKey($result, $exam, $version, $now->addHour()))->toBeFalse();
});
