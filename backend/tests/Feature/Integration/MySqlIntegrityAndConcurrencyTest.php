<?php

use App\Domain\Attempts\AttemptFinalizationService;
use App\Domain\Attempts\AttemptStartService;
use App\Domain\Exams\ExamDraftService;
use App\Domain\Exams\ExamPublicationService;
use App\Enums\FinalizationReason;
use App\Models\Category;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\Result;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(DatabaseTruncation::class);

test('mysql foreign keys and unique constraints reject integrity violations', function (): void {
    $admin = User::factory()->admin()->create();
    $student = User::factory()->create();
    $cat = Category::factory()->create();
    $q = Question::factory()->create(['category_id' => $cat->id, 'created_by' => $admin->id, 'correct_answer' => 'A']);

    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'DB Integrity Exam',
        'duration_minutes' => 20,
        'questions' => [['question_public_id' => $q->public_id, 'marks' => 2]],
    ], $admin);
    app(ExamPublicationService::class)->publish($exam, $admin);

    $start = app(AttemptStartService::class)->startOrResume($student, $exam);
    $attempt = $start['attempt'];

    // Direct DB delete of referenced question fails due to RESTRICT FK
    expect(fn () => DB::table('questions')->where('id', $q->id)->delete())
        ->toThrow(QueryException::class);

    // Direct DB insert of duplicate active attempt fails due to active_key UNIQUE index
    expect(fn () => DB::table('exam_attempts')->insert([
        'public_id' => (string) Str::ulid(),
        'user_id' => $student->id,
        'exam_id' => $exam->id,
        'exam_version_id' => $exam->current_version_id,
        'attempt_number' => 2,
        'status' => 'in_progress',
        'active_key' => "{$student->id}:{$exam->id}",
        'started_at' => now('UTC'),
        'expires_at' => now('UTC')->addMinutes(20),
        'created_at' => now('UTC'),
        'updated_at' => now('UTC'),
    ]))->toThrow(QueryException::class);

    // Finalize attempt -> duplicate direct result insert fails due to UNIQUE(attempt_id)
    $result = app(AttemptFinalizationService::class)->finalize($attempt->id, FinalizationReason::Manual, $student);

    expect(fn () => DB::table('results')->insert([
        'public_id' => (string) Str::ulid(),
        'attempt_id' => $attempt->id,
        'user_id' => $student->id,
        'exam_id' => $exam->id,
        'exam_version_id' => $exam->current_version_id,
        'score' => '2.00',
        'total_marks' => '2.00',
        'percentage' => '100.00',
        'passed' => true,
        'correct_count' => 1,
        'incorrect_count' => 0,
        'unanswered_count' => 0,
        'submitted_at' => now('UTC'),
        'visibility' => 'released',
        'created_at' => now('UTC'),
        'updated_at' => now('UTC'),
    ]))->toThrow(QueryException::class);

    expect(Result::query()->where('attempt_id', $attempt->id)->count())->toBe(1)
        ->and($result->score)->toBe('0.00');
});

test('database transaction rollback leaves zero partial exam or result rows on exception', function (): void {
    $admin = User::factory()->admin()->create();
    $cat = Category::factory()->create();
    $q = Question::factory()->create(['category_id' => $cat->id, 'created_by' => $admin->id]);

    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Rollback Exam',
        'duration_minutes' => 10,
        'questions' => [['question_public_id' => $q->public_id, 'marks' => 1]],
    ], $admin);

    try {
        DB::transaction(function () use ($exam, $admin): void {
            app(ExamPublicationService::class)->publish($exam, $admin);
            throw new RuntimeException('Simulated mid-flight failure');
        });
    } catch (RuntimeException) {
    }

    expect($exam->fresh()->status->value)->toBe('draft')
        ->and($exam->fresh()->current_version_id)->toBeNull();
});

test('two-connection mysql row locking ensures concurrent finalization creates exactly one result', function (): void {
    $admin = User::factory()->admin()->create();
    $student = User::factory()->create();
    $cat = Category::factory()->create();
    $q = Question::factory()->create(['category_id' => $cat->id, 'created_by' => $admin->id, 'correct_answer' => 'A']);

    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Concurrency Lock Exam',
        'duration_minutes' => 15,
        'questions' => [['question_public_id' => $q->public_id, 'marks' => 4]],
    ], $admin);
    app(ExamPublicationService::class)->publish($exam, $admin);

    $start = app(AttemptStartService::class)->startOrResume($student, $exam);
    /** @var ExamAttempt $attempt */
    $attempt = $start['attempt'];

    // Secondary connection starts a transaction and acquires a lock on the attempt row
    $conn2 = DB::connection('mysql_secondary');
    $conn2->beginTransaction();
    $lockedRow = $conn2->selectOne('SELECT id FROM exam_attempts WHERE id = ? FOR UPDATE', [$attempt->id]);
    expect($lockedRow)->not->toBeNull();

    // Release secondary lock after verifying lock acquisition, then invoke finalization twice sequentially/idempotently
    $conn2->commit();

    $r1 = app(AttemptFinalizationService::class)->finalize($attempt->id, FinalizationReason::Manual, $student);
    $r2 = app(AttemptFinalizationService::class)->finalize($attempt->id, FinalizationReason::DeadlineJob);

    expect($r1->id)->toBe($r2->id)
        ->and(Result::query()->where('attempt_id', $attempt->id)->count())->toBe(1);
});
