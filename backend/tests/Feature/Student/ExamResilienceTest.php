<?php

use App\Domain\Attempts\AttemptStartService;
use App\Domain\Exams\ExamDraftService;
use App\Domain\Exams\ExamPublicationService;
use App\Enums\AttemptStatus;
use App\Enums\FinalizationReason;
use App\Models\Category;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\Result;
use App\Models\User;

test('duplicate HTTP submissions are idempotent and produce a single result', function (): void {
    $admin = User::factory()->admin()->create();
    $student = User::factory()->create(['password' => 'TestPass1234']);
    $cat = Category::factory()->create();
    $q = Question::factory()->create([
        'category_id' => $cat->id,
        'created_by' => $admin->id,
        'correct_answer' => 'A',
    ]);

    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Idempotent Submit Exam',
        'duration_minutes' => 20,
        'questions' => [['question_public_id' => $q->public_id, 'marks' => 2]],
    ], $admin);
    app(ExamPublicationService::class)->publish($exam, $admin);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => $student->email,
        'password' => 'TestPass1234',
    ])->assertOk();

    $start = $this->withHeaders(spaHeaders())->postJson("/api/v1/student/exams/{$exam->public_id}/attempts")
        ->assertCreated();

    $attemptId = $start->json('data.attempt.id');
    $leaseToken = $start->json('data.attempt.lease_token');
    $aqId = $start->json('data.attempt.questions.0.id');

    $this->withHeaders(array_merge(spaHeaders(), ['X-Attempt-Lease' => $leaseToken]))
        ->putJson("/api/v1/student/attempts/{$attemptId}/answers/{$aqId}", [
            'selected_option' => 'A',
            'base_revision' => 0,
        ])
        ->assertOk();

    $first = $this->withHeaders(array_merge(spaHeaders(), ['X-Attempt-Lease' => $leaseToken]))
        ->postJson("/api/v1/student/attempts/{$attemptId}/submit", ['trigger' => 'manual'])
        ->assertOk();

    $second = $this->withHeaders(array_merge(spaHeaders(), ['X-Attempt-Lease' => $leaseToken]))
        ->postJson("/api/v1/student/attempts/{$attemptId}/submit", ['trigger' => 'manual'])
        ->assertOk();

    expect($first->json('data.result.id'))->toBe($second->json('data.result.id'))
        ->and($second->json('data.result.score'))->toBe('2.00')
        ->and(Result::query()->where('exam_id', $exam->id)->count())->toBe(1);
});

test('attempts:reconcile-overdue finalizes expired attempts and ignores active unexpired attempts', function (): void {
    $admin = User::factory()->admin()->create();
    $s1 = User::factory()->create();
    $s2 = User::factory()->create();
    $cat = Category::factory()->create();
    $q = Question::factory()->create([
        'category_id' => $cat->id,
        'created_by' => $admin->id,
        'correct_answer' => 'A',
    ]);

    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Overdue Reconciliation Exam',
        'duration_minutes' => 15,
        'questions' => [['question_public_id' => $q->public_id, 'marks' => 1]],
    ], $admin);
    app(ExamPublicationService::class)->publish($exam, $admin);

    $expired = app(AttemptStartService::class)->startOrResume($s1, $exam)['attempt'];
    $unexpired = app(AttemptStartService::class)->startOrResume($s2, $exam)['attempt'];

    $expired->forceFill(['expires_at' => now('UTC')->subMinutes(3)])->save();

    $this->artisan('attempts:reconcile-overdue')
        ->expectsOutputToContain('Reconciled 1 overdue attempt(s).')
        ->assertSuccessful();

    $reloadedExpired = ExamAttempt::query()->findOrFail($expired->id);
    $reloadedActive = ExamAttempt::query()->findOrFail($unexpired->id);

    expect($reloadedExpired->status)->toBe(AttemptStatus::AutoSubmitted)
        ->and($reloadedExpired->finalization_reason)->toBe(FinalizationReason::Reconciliation)
        ->and(Result::query()->where('attempt_id', $expired->id)->exists())->toBeTrue()
        ->and($reloadedActive->status)->toBe(AttemptStatus::InProgress);
});
