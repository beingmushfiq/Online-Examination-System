<?php

use App\Domain\Attempts\AnswerService;
use App\Domain\Attempts\AttemptFinalizationService;
use App\Domain\Attempts\AttemptStartService;
use App\Domain\Exams\ExamDraftService;
use App\Domain\Exams\ExamPublicationService;
use App\Domain\Support\CsvSanitizer;
use App\Enums\FinalizationReason;
use App\Models\Category;
use App\Models\Question;
use App\Models\User;

test('csv sanitizer neutralizes spreadsheet formula injection prefixes', function (): void {
    expect(CsvSanitizer::sanitizeCell('=CMD|"/C calc"!A0'))->toBe("'=CMD|\"/C calc\"!A0")
        ->and(CsvSanitizer::sanitizeCell('+SUM(A1:A2)'))->toBe("'+SUM(A1:A2)")
        ->and(CsvSanitizer::sanitizeCell('-2+3'))->toBe("'-2+3")
        ->and(CsvSanitizer::sanitizeCell('@import'))->toBe("'@import")
        ->and(CsvSanitizer::sanitizeCell("\t=1+1"))->toBe("'\t=1+1")
        ->and(CsvSanitizer::sanitizeCell('Normal text'))->toBe('Normal text');
});

test('admin can validate dry-run csv import, commit valid batch, and export formula-safe csvs', function (): void {
    $admin = User::factory()->admin()->create(['password' => 'AdminPass123']);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => $admin->email,
        'password' => 'AdminPass123',
    ])->assertOk();

    // Dry-run rejects invalid row and detects duplicate row inside the same CSV
    $invalidCsv = implode("\n", [
        'category,question_text,option_a,option_b,option_c,option_d,correct_answer,difficulty',
        'Algorithms,"What is Big-O of binary search?",O(1),O(log n),O(n),O(n^2),B,easy',
        'Algorithms,"What is Big-O of binary search?",O(1),O(log n),O(n),O(n^2),B,easy',
        'Algorithms,"Bad?",,,,Z,unknown',
    ]);

    $dry = $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/questions/import', [
        'csv' => $invalidCsv,
        'dry_run' => true,
    ])->assertOk();

    expect($dry->json('data.valid_count'))->toBe(1)
        ->and($dry->json('data.error_count'))->toBe(2)
        ->and($dry->json('data.duplicate_count'))->toBe(1)
        ->and(Question::query()->count())->toBe(0);

    // Committing a batch containing an invalid row rejects cleanly with 422
    $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/questions/import', [
        'csv' => $invalidCsv,
        'dry_run' => false,
    ])->assertStatus(422);
    expect(Question::query()->count())->toBe(0);

    // Valid CSV batch imports atomically and neutralizes formula payloads on export
    $validCsv = implode("\n", [
        'category,question_text,option_a,option_b,option_c,option_d,correct_answer,difficulty,status',
        'Systems,"=HYPERLINK(\"https://evil.example\") Which primitive ensures mutual exclusion?",Mutex,CDN,CSS,PNG,A,medium,active',
    ]);

    $commit = $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/questions/import', [
        'csv' => $validCsv,
        'dry_run' => false,
    ])->assertCreated();

    expect($commit->json('data.imported_count'))->toBe(1)
        ->and(Category::query()->where('name', 'Systems')->exists())->toBeTrue();

    $export = $this->withHeaders(spaHeaders())->get('/api/v1/admin/questions/export')->assertOk();
    expect((string) $export->headers->get('content-type'))->toContain('text/csv')
        ->and((string) $export->getContent())->toContain("'=HYPERLINK");
});

test('exam report computes item analytics with discrimination index and ops sweeps enforce sudo', function (): void {
    $admin = User::factory()->admin()->create(['password' => 'AdminPass123']);
    $cat = Category::factory()->create();
    $q1 = Question::factory()->create([
        'category_id' => $cat->id,
        'created_by' => $admin->id,
        'correct_answer' => 'A',
    ]);
    $q2 = Question::factory()->create([
        'category_id' => $cat->id,
        'created_by' => $admin->id,
        'correct_answer' => 'C',
    ]);

    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Psychometric Report Exam',
        'duration_minutes' => 30,
        'pass_marks' => 1.00,
        'questions' => [
            ['question_public_id' => $q1->public_id, 'marks' => 1],
            ['question_public_id' => $q2->public_id, 'marks' => 1],
        ],
    ], $admin);
    app(ExamPublicationService::class)->publish($exam, $admin);

    // 4 students submit to exercise discrimination index & results CSV export
    foreach ([['A', 'C'], ['A', 'C'], ['A', 'B'], ['D', 'B']] as $choices) {
        $student = User::factory()->create(['name' => '=EvilName']);
        $started = app(AttemptStartService::class)->startOrResume($student, $exam);
        $aqs = $started['attempt']->attemptQuestions()->orderBy('position')->get();

        app(AnswerService::class)->saveAnswer(
            $started['attempt'],
            $aqs[0],
            $choices[0],
            0,
            $started['lease_token'],
        );
        app(AnswerService::class)->saveAnswer(
            $started['attempt'],
            $aqs[1],
            $choices[1],
            0,
            $started['lease_token'],
        );
        app(AttemptFinalizationService::class)->finalize(
            $started['attempt']->id,
            FinalizationReason::Manual,
            $student,
        );
    }

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => $admin->email,
        'password' => 'AdminPass123',
    ])->assertOk();

    $report = $this->withHeaders(spaHeaders())->getJson("/api/v1/admin/reports/exams/{$exam->public_id}")->assertOk();
    expect($report->json('data.summary.total_results'))->toBe(4)
        ->and($report->json('data.summary.pass_rate'))->toBe(75)
        ->and($report->json('data.items'))->toHaveCount(2)
        ->and($report->json('data.items.0.correct_rate'))->toBe(75)
        ->and($report->json('data.items.1.correct_rate'))->toBe(50)
        ->and($report->json('data.items.1.discrimination_index'))->toBe(1);

    $resultsCsv = $this->withHeaders(spaHeaders())->get('/api/v1/admin/results/export')->assertOk();
    expect((string) $resultsCsv->getContent())->toContain("'=EvilName");

    $ops = $this->withHeaders(spaHeaders())->getJson('/api/v1/admin/ops')->assertOk();
    expect($ops->json('data.health.database_ok'))->toBeTrue()
        ->and($ops->json('data.settings.admin_mfa_enforced'))->toBeBool();

    // Operations mutations require active sudo session
    $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/ops/reconcile-overdue')
        ->assertStatus(403)
        ->assertJsonPath('code', 'SUDO_REQUIRED');

    $this->withHeaders(spaHeaders())->postJson('/api/v1/me/confirm-access', ['password' => 'AdminPass123'])->assertOk();

    $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/ops/reconcile-overdue')
        ->assertOk()
        ->assertJsonPath('data.reconciled_count', 0);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/ops/release-due-results')
        ->assertOk()
        ->assertJsonPath('data.released_count', 0);
});
