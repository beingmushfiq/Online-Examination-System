<?php

use App\Domain\Exams\ExamDraftService;
use App\Domain\Exams\ExamLifecycleService;
use App\Domain\Exams\ExamPublicationService;
use App\Domain\Questions\QuestionService;
use App\Enums\AttemptStatus;
use App\Enums\ResultReleasePolicy;
use App\Jobs\FinalizeAttemptAtDeadline;
use App\Models\Category;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\User;
use Illuminate\Support\Facades\Queue;

test('student starts exam, saves answers with lease and revision control, recovers on refresh, and submits without leaking answer keys', function (): void {
    Queue::fake();
    $admin = User::factory()->admin()->create();
    $student = User::factory()->create();
    $cat = Category::factory()->create();

    $q1 = Question::factory()->create([
        'category_id' => $cat->id,
        'question_text' => 'Original Q1 Text?',
        'option_a' => 'Opt A',
        'option_b' => 'Opt B',
        'option_c' => 'Opt C',
        'option_d' => 'Opt D',
        'correct_answer' => 'B',
        'explanation' => 'Secret Explanation B',
        'created_by' => $admin->id,
    ]);
    $q2 = Question::factory()->create([
        'category_id' => $cat->id,
        'correct_answer' => 'D',
        'created_by' => $admin->id,
    ]);

    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Systems Exam',
        'duration_minutes' => 30,
        'pass_marks' => 1.00,
        'available_from' => now('UTC')->subMinutes(10),
        'available_until' => now('UTC')->addHours(2),
        'max_attempts' => 1,
        'shuffle_options' => true,
        'show_score_after_submission' => true,
        'show_correct_answers' => true,
        'questions' => [
            ['question_public_id' => $q1->public_id, 'marks' => 2.00],
            ['question_public_id' => $q2->public_id, 'marks' => 2.00],
        ],
    ], $admin);
    app(ExamPublicationService::class)->publish($exam, $admin);

    $this->actingAs($student, 'web');

    // Exam detail & start must NEVER include correct_answer or explanation
    $detail = $this->withHeaders(spaHeaders())->getJson("/api/v1/student/exams/{$exam->public_id}")->assertOk();
    expect($detail->getContent())->not->toContain('correct_answer')
        ->and($detail->getContent())->not->toContain('Secret Explanation B');

    $start = $this->withHeaders(spaHeaders())->postJson("/api/v1/student/exams/{$exam->public_id}/attempts")
        ->assertCreated();

    Queue::assertPushed(FinalizeAttemptAtDeadline::class);

    $rawStart = $start->getContent() ?: '';
    expect($rawStart)->not->toContain('correct_answer')
        ->and($rawStart)->not->toContain('Secret Explanation B');

    $attemptId = $start->json('data.attempt.id');
    $leaseToken = $start->json('data.attempt.lease_token');
    $questions = $start->json('data.attempt.questions');
    $aq1Id = $questions[0]['id'];
    $aq2Id = $questions[1]['id'];

    // Save answer with valid lease and base_revision = 0
    $this->withHeaders(array_merge(spaHeaders(), ['X-Attempt-Lease' => $leaseToken]))
        ->putJson("/api/v1/student/attempts/{$attemptId}/answers/{$aq1Id}", [
            'selected_option' => 'B',
            'base_revision' => 0,
        ])
        ->assertOk()
        ->assertJsonPath('data.revision', 1);

    // Idempotent duplicate retry with base_revision = 0 and same value succeeds
    $this->withHeaders(array_merge(spaHeaders(), ['X-Attempt-Lease' => $leaseToken]))
        ->putJson("/api/v1/student/attempts/{$attemptId}/answers/{$aq1Id}", [
            'selected_option' => 'B',
            'base_revision' => 0,
        ])
        ->assertOk()
        ->assertJsonPath('data.revision', 1);

    // Stale revision with different option -> 409 ANSWER_CONFLICT
    $this->withHeaders(array_merge(spaHeaders(), ['X-Attempt-Lease' => $leaseToken]))
        ->putJson("/api/v1/student/attempts/{$attemptId}/answers/{$aq1Id}", [
            'selected_option' => 'A',
            'base_revision' => 0,
        ])
        ->assertStatus(409)
        ->assertJsonPath('code', 'ANSWER_CONFLICT');

    // Second tab trying to acquire lease without takeover -> 409 LEASE_HELD
    $this->withHeaders(spaHeaders())->postJson("/api/v1/student/attempts/{$attemptId}/lease", [
        'takeover' => false,
    ])->assertStatus(409)->assertJsonPath('code', 'LEASE_HELD');

    // Second tab takes over lease -> original tab gets 409 LEASE_LOST
    $takeover = $this->withHeaders(spaHeaders())->postJson("/api/v1/student/attempts/{$attemptId}/lease", [
        'takeover' => true,
    ])->assertOk();
    $newLease = $takeover->json('data.lease_token');

    $this->withHeaders(array_merge(spaHeaders(), ['X-Attempt-Lease' => $leaseToken]))
        ->putJson("/api/v1/student/attempts/{$attemptId}/answers/{$aq2Id}", [
            'selected_option' => 'D',
            'base_revision' => 0,
        ])
        ->assertStatus(409)
        ->assertJsonPath('code', 'LEASE_LOST');

    // Refresh recovery via GET attempt restores saved answer for Q1
    $resumed = $this->withHeaders(spaHeaders())->getJson("/api/v1/student/attempts/{$attemptId}")->assertOk();
    expect($resumed->json('data.attempt.questions.0.selected_option'))->toBe('B')
        ->and($resumed->json('data.attempt.questions.0.revision'))->toBe(1);

    // Admin edits Q1 in the question bank AFTER attempt started -> snapshot remains intact!
    app(QuestionService::class)->update($q1, [
        'question_text' => 'Edited Q1 Text?',
        'correct_answer' => 'A',
    ], $admin);

    // Submit with new lease
    $submit = $this->withHeaders(spaHeaders())->postJson("/api/v1/student/attempts/{$attemptId}/submit")
        ->assertOk()
        ->assertJsonPath('data.result.score', '2.00')
        ->assertJsonPath('data.result.total_marks', '4.00')
        ->assertJsonPath('data.result.percentage', '50.00')
        ->assertJsonPath('data.result.answer_keys_visible', false);

    // Answer keys still hidden because exam window hasn't ended yet
    expect($submit->getContent())->not->toContain('Secret Explanation B');

    // Duplicate submit is idempotent (same result, 200 OK)
    $this->withHeaders(spaHeaders())->postJson("/api/v1/student/attempts/{$attemptId}/submit")
        ->assertOk()
        ->assertJsonPath('data.result.id', $submit->json('data.result.id'));

    // Answer mutation after finalization rejected with 409 ATTEMPT_FINALIZED
    $this->withHeaders(array_merge(spaHeaders(), ['X-Attempt-Lease' => $newLease]))
        ->putJson("/api/v1/student/attempts/{$attemptId}/answers/{$aq2Id}", [
            'selected_option' => 'D',
            'base_revision' => 0,
        ])
        ->assertStatus(409)
        ->assertJsonPath('code', 'ATTEMPT_FINALIZED');

    // Max attempts = 1 enforced
    $this->withHeaders(spaHeaders())->postJson("/api/v1/student/exams/{$exam->public_id}/attempts")
        ->assertStatus(409)
        ->assertJsonPath('code', 'MAX_ATTEMPTS_REACHED');

    // Once admin closes the exam, answer keys become visible on student result
    app(ExamLifecycleService::class)->close($exam->fresh(), $admin);
    $resultId = $submit->json('data.result.id');
    $this->withHeaders(spaHeaders())->getJson("/api/v1/student/results/{$resultId}")
        ->assertOk()
        ->assertJsonPath('data.result.answer_keys_visible', true)
        ->assertJsonPath('data.result.questions.0.question_text', 'Original Q1 Text?')
        ->assertJsonPath('data.result.questions.0.correct_answer', 'B');
});

test('overdue attempt rejects late answer saves past 2s grace and reconciles with stored deadline timestamp', function (): void {
    Queue::fake();
    $admin = User::factory()->admin()->create();
    $student = User::factory()->create();
    $cat = Category::factory()->create();
    $q = Question::factory()->create(['category_id' => $cat->id, 'created_by' => $admin->id, 'correct_answer' => 'A']);

    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Timed AutoSubmit Exam',
        'duration_minutes' => 5,
        'result_release_policy' => ResultReleasePolicy::AfterExamCloses->value,
        'questions' => [['question_public_id' => $q->public_id, 'marks' => 1]],
    ], $admin);
    app(ExamPublicationService::class)->publish($exam, $admin);

    $this->actingAs($student, 'web');
    $start = $this->withHeaders(spaHeaders())->postJson("/api/v1/student/exams/{$exam->public_id}/attempts")->assertCreated();
    $attemptId = $start->json('data.attempt.id');
    $leaseToken = $start->json('data.attempt.lease_token');
    $aqId = $start->json('data.attempt.questions.0.id');

    $attempt = ExamAttempt::query()->where('public_id', $attemptId)->firstOrFail();
    $expiresAt = $attempt->expires_at->toImmutable();

    // Travel 3 seconds past expires_at -> past 2s grace -> rejected with ATTEMPT_EXPIRED
    $this->travelTo($expiresAt->addSeconds(3));
    $this->withHeaders(array_merge(spaHeaders(), ['X-Attempt-Lease' => $leaseToken]))
        ->putJson("/api/v1/student/attempts/{$attemptId}/answers/{$aqId}", [
            'selected_option' => 'A',
            'base_revision' => 0,
        ])
        ->assertStatus(409)
        ->assertJsonPath('code', 'ATTEMPT_EXPIRED');

    // Overdue reconciliation runs 5 minutes late -> submitted_at MUST equal expires_at
    $this->travelTo($expiresAt->addMinutes(5));
    $this->artisan('attempts:reconcile-overdue')->assertSuccessful();

    $fresh = $attempt->fresh();
    expect($fresh->status)->toBe(AttemptStatus::AutoSubmitted)
        ->and($fresh->submitted_at->equalTo($expiresAt))->toBeTrue();

    // Closing exam triggers results:release-due
    app(ExamLifecycleService::class)->close($exam->fresh(), $admin);
    $this->artisan('results:release-due')->assertSuccessful();
    expect($fresh->result->visibility->value)->toBe('released');
});
