<?php

use App\Domain\Exams\ExamDraftService;
use App\Domain\Exams\ExamPublicationService;
use App\Enums\AccountStatus;
use App\Enums\AttemptStatus;
use App\Enums\ResultReleasePolicy;
use App\Enums\ResultVisibility;
use App\Enums\UserRole;
use App\Exceptions\ImmutableResultException;
use App\Models\Category;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\Result;
use App\Models\User;
use Illuminate\Support\Facades\DB;

test('suspending a student requires sudo, revokes sessions, and voids active attempts without consuming quota', function (): void {
    $admin = User::factory()->admin()->create(['password' => 'AdminPass123']);
    $student = User::factory()->create(['password' => 'TestPass1234']);
    $cat = Category::factory()->create();
    $q = Question::factory()->create(['category_id' => $cat->id, 'created_by' => $admin->id, 'correct_answer' => 'A']);

    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Suspension Policy Exam',
        'duration_minutes' => 30,
        'max_attempts' => 1,
        'questions' => [['question_public_id' => $q->public_id, 'marks' => 1]],
    ], $admin);
    app(ExamPublicationService::class)->publish($exam, $admin);

    // Student starts attempt via real login and holds an extra DB session
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => $student->email,
        'password' => 'TestPass1234',
    ])->assertOk();

    $start = $this->withHeaders(spaHeaders())->postJson("/api/v1/student/exams/{$exam->public_id}/attempts")
        ->assertCreated();
    $attemptId = $start->json('data.attempt.id');

    DB::table('sessions')->insert([
        'id' => 'student-live-session',
        'user_id' => $student->id,
        'ip_address' => '127.0.0.1',
        'user_agent' => 'StudentBrowser',
        'payload' => base64_encode(serialize([])),
        'last_activity' => now('UTC')->timestamp,
    ]);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/logout')->assertOk();
    $this->app['auth']->forgetGuards();

    // Admin logs in and tries suspend without sudo -> 403 SUDO_REQUIRED
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => $admin->email,
        'password' => 'AdminPass123',
    ])->assertOk();

    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/students/{$student->public_id}/suspend", [
        'reason' => 'Academic misconduct investigation',
    ])->assertStatus(403)->assertJsonPath('code', 'SUDO_REQUIRED');

    // Confirm sudo and suspend
    $this->withHeaders(spaHeaders())->postJson('/api/v1/me/confirm-access', [
        'password' => 'AdminPass123',
    ])->assertOk();

    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/students/{$student->public_id}/suspend", [
        'reason' => 'Academic misconduct investigation',
    ])->assertOk()->assertJsonPath('data.student.status', AccountStatus::Suspended->value);

    $attempt = ExamAttempt::query()->where('public_id', $attemptId)->firstOrFail();
    expect($attempt->status)->toBe(AttemptStatus::Voided)
        ->and($attempt->void_reason)->toBe('account_suspended')
        ->and($attempt->active_key)->toBeNull()
        ->and(DB::table('sessions')->where('user_id', $student->id)->exists())->toBeFalse();

    // Reactivate student -> voided attempt does NOT consume max_attempts = 1
    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/students/{$student->public_id}/reactivate", [
        'reason' => 'Cleared after review',
    ])->assertOk()->assertJsonPath('data.student.status', AccountStatus::Active->value);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/logout')->assertOk();
    $this->app['auth']->forgetGuards();

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => $student->email,
        'password' => 'TestPass1234',
    ])->assertOk();

    $this->withHeaders(spaHeaders())->postJson("/api/v1/student/exams/{$exam->public_id}/attempts")
        ->assertCreated()
        ->assertJsonPath('data.attempt.attempt_number', 2);
});

test('admin provisions another admin under sudo and controls result visibility without mutating score', function (): void {
    $admin = User::factory()->admin()->create(['password' => 'AdminPass123']);
    $student = User::factory()->create(['password' => 'TestPass1234']);
    $cat = Category::factory()->create();
    $q = Question::factory()->create(['category_id' => $cat->id, 'created_by' => $admin->id, 'correct_answer' => 'C']);

    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Manual Release Exam',
        'duration_minutes' => 20,
        'result_release_policy' => ResultReleasePolicy::Manual->value,
        'questions' => [['question_public_id' => $q->public_id, 'marks' => 5]],
    ], $admin);
    app(ExamPublicationService::class)->publish($exam, $admin);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => $student->email,
        'password' => 'TestPass1234',
    ])->assertOk();

    $start = $this->withHeaders(spaHeaders())->postJson("/api/v1/student/exams/{$exam->public_id}/attempts")->assertCreated();
    $attemptId = $start->json('data.attempt.id');
    $submit = $this->withHeaders(spaHeaders())->postJson("/api/v1/student/attempts/{$attemptId}/submit")->assertOk();
    $resultId = $submit->json('data.result.id');

    // Result is pending_release -> score hidden from student
    expect($submit->json('data.result.score_visible'))->toBeFalse()
        ->and($submit->json('data.result.score'))->toBeNull();

    // Score columns cannot be mutated directly
    $result = Result::query()->where('public_id', $resultId)->firstOrFail();
    expect(fn () => $result->forceFill(['score' => '5.00'])->save())->toThrow(ImmutableResultException::class);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/logout')->assertOk();
    $this->app['auth']->forgetGuards();

    // Admin authenticates with sudo, releases result, and provisions new admin
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => $admin->email,
        'password' => 'AdminPass123',
    ])->assertOk();

    $this->withHeaders(spaHeaders())->postJson('/api/v1/me/confirm-access', ['password' => 'AdminPass123'])->assertOk();

    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/results/{$resultId}/release", [
        'reason' => 'Grading verified',
    ])->assertOk()->assertJsonPath('data.result.visibility', ResultVisibility::Released->value);

    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/results/{$resultId}/withhold", [
        'reason' => 'Audit spot check',
    ])->assertOk()->assertJsonPath('data.result.visibility', ResultVisibility::Withheld->value);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/admins', [
        'name' => 'Second Admin',
        'email' => 'second-admin@example.com',
        'password' => 'AdminStrongPass99',
        'password_confirmation' => 'AdminStrongPass99',
    ])->assertCreated()->assertJsonPath('data.admin.role', UserRole::Admin->value);

    $dashboard = $this->withHeaders(spaHeaders())->getJson('/api/v1/admin/dashboard')->assertOk();
    expect($dashboard->json('data.metrics.total_attempts'))->toBe(1)
        ->and($dashboard->json('data.participation'))->toHaveCount(1)
        ->and($dashboard->json('data.score_distribution'))->toHaveCount(5);
});
