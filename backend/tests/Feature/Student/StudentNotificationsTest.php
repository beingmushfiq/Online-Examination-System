<?php

use App\Domain\Attempts\AttemptFinalizationService;
use App\Domain\Attempts\AttemptStartService;
use App\Domain\Exams\ExamDraftService;
use App\Domain\Exams\ExamPublicationService;
use App\Enums\FinalizationReason;
use App\Enums\ResultReleasePolicy;
use App\Models\Category;
use App\Models\Question;
use App\Models\User;

test('student receives notification when result is released and can mark notifications read', function (): void {
    $admin = User::factory()->admin()->create(['password' => 'AdminPass123']);
    $student = User::factory()->create(['password' => 'TestPass1234']);
    $otherStudent = User::factory()->create(['password' => 'TestPass1234']);
    $cat = Category::factory()->create();
    $q = Question::factory()->create(['category_id' => $cat->id, 'created_by' => $admin->id, 'correct_answer' => 'A']);

    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Notification Policy Exam',
        'duration_minutes' => 30,
        'result_release_policy' => ResultReleasePolicy::Manual->value,
        'questions' => [['question_public_id' => $q->public_id, 'marks' => 1]],
    ], $admin);
    app(ExamPublicationService::class)->publish($exam, $admin);

    $started = app(AttemptStartService::class)->startOrResume($student, $exam);
    $result = app(AttemptFinalizationService::class)->finalize(
        $started['attempt']->id,
        FinalizationReason::Manual,
        $student,
    );

    // Admin releases the pending result via sudo-authenticated HTTP session
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => $admin->email,
        'password' => 'AdminPass123',
    ])->assertOk();
    $this->withHeaders(spaHeaders())->postJson('/api/v1/me/confirm-access', ['password' => 'AdminPass123'])->assertOk();
    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/results/{$result->public_id}/release", [
        'reason' => 'Grades finalized',
    ])->assertOk();
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/logout')->assertOk();
    $this->app['auth']->forgetGuards();

    // Another student does not see this notification
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => $otherStudent->email,
        'password' => 'TestPass1234',
    ])->assertOk();
    $this->withHeaders(spaHeaders())->getJson('/api/v1/student/notifications')
        ->assertOk()
        ->assertJsonPath('data.unread_count', 0);
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/logout')->assertOk();
    $this->app['auth']->forgetGuards();

    // Target student lists unread notification and marks it read
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => $student->email,
        'password' => 'TestPass1234',
    ])->assertOk();

    $list = $this->withHeaders(spaHeaders())->getJson('/api/v1/student/notifications')->assertOk();
    expect($list->json('data.unread_count'))->toBe(1)
        ->and($list->json('data.notifications.0.result_id'))->toBe($result->public_id);

    $notificationId = $list->json('data.notifications.0.id');
    $this->withHeaders(spaHeaders())->postJson("/api/v1/student/notifications/{$notificationId}/read")->assertOk();

    $after = $this->withHeaders(spaHeaders())->getJson('/api/v1/student/notifications')->assertOk();
    expect($after->json('data.unread_count'))->toBe(0);
});
