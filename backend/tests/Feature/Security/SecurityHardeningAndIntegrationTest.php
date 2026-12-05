<?php

use App\Domain\Attempts\AttemptStartService;
use App\Domain\Exams\ExamDraftService;
use App\Domain\Exams\ExamPublicationService;
use App\Enums\AccountStatus;
use App\Enums\AttemptStatus;
use App\Models\Category;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\User;
use Illuminate\Http\UploadedFile;

test('deprecated probe routes and redundant exam versions route return 404', function (): void {
    $admin = User::factory()->admin()->create();
    $cat = Category::factory()->create();
    $q = Question::factory()->create(['category_id' => $cat->id, 'created_by' => $admin->id]);
    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Probe Removal Exam',
        'duration_minutes' => 15,
        'questions' => [['question_public_id' => $q->public_id, 'marks' => 1]],
    ], $admin);

    $this->actingAs($admin, 'web');

    $this->withHeaders(spaHeaders())->getJson('/api/v1/admin/status')->assertNotFound();
    $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/sudo-check')->assertNotFound();
    $this->withHeaders(spaHeaders())->getJson("/api/v1/admin/exams/{$exam->public_id}/versions")->assertNotFound();
});

test('search endpoints escape LIKE wildcards and reject invalid filter query parameters with 422', function (): void {
    $admin = User::factory()->admin()->create();
    $cat = Category::factory()->create();

    Question::factory()->create([
        'category_id' => $cat->id,
        'created_by' => $admin->id,
        'question_text' => 'What is 100% CPU utilization?',
    ]);
    Question::factory()->create([
        'category_id' => $cat->id,
        'created_by' => $admin->id,
        'question_text' => 'Normal unpercent question prompt',
    ]);

    User::factory()->create(['name' => 'Percent_Student', 'email' => 'percent_student@example.com']);
    User::factory()->create(['name' => 'Regular Student', 'email' => 'regular@example.com']);

    $this->actingAs($admin, 'web');

    // Literal '%' only matches the question containing '%' instead of acting as wildcard
    $qRes = $this->withHeaders(spaHeaders())->getJson('/api/v1/admin/questions?search='.urlencode('%'))
        ->assertOk();
    expect($qRes->json('data.questions'))->toHaveCount(1)
        ->and($qRes->json('data.questions.0.question_text'))->toContain('100%');

    // Literal '_' only matches the user containing '_' instead of matching every row
    $sRes = $this->withHeaders(spaHeaders())->getJson('/api/v1/admin/students?search='.urlencode('_'))
        ->assertOk();
    expect($sRes->json('data.students'))->toHaveCount(1)
        ->and($sRes->json('data.students.0.name'))->toBe('Percent_Student');

    // Invalid filter date/enum must cleanly return 422 instead of MySQL 500
    $this->withHeaders(spaHeaders())
        ->getJson('/api/v1/admin/results?date_from=not-a-date')
        ->assertStatus(422)
        ->assertJsonPath('code', 'VALIDATION_FAILED');

    $this->withHeaders(spaHeaders())
        ->getJson('/api/v1/admin/attempts?status=nonexistent')
        ->assertStatus(422)
        ->assertJsonPath('code', 'VALIDATION_FAILED');
});

test('csv import FormRequest rejects disallowed files and supports multipart UploadedFile safely', function (): void {
    $admin = User::factory()->admin()->create();
    $this->actingAs($admin, 'web');

    // Reject binary NUL-byte payload disguised as .csv
    $binaryFile = UploadedFile::fake()->createWithContent('bad.csv', "category,question_text\0,option_a\nX,Y,A");
    $this->withHeaders(spaHeaders())->post('/api/v1/admin/questions/import', [
        'file' => $binaryFile,
        'dry_run' => '1',
    ], ['Accept' => 'application/json'])
        ->assertStatus(422)
        ->assertJsonPath('code', 'VALIDATION_FAILED');

    // Reject disallowed extension/MIME
    $exeFile = UploadedFile::fake()->create('script.php', 4, 'application/x-httpd-php');
    $this->withHeaders(spaHeaders())->post('/api/v1/admin/questions/import', [
        'file' => $exeFile,
        'dry_run' => '1',
    ], ['Accept' => 'application/json'])
        ->assertStatus(422)
        ->assertJsonPath('code', 'VALIDATION_FAILED');

    // Accept valid CSV UploadedFile in multipart FormData (dry-run then commit)
    $csvContent = implode("\n", [
        'category,question_text,option_a,option_b,option_c,option_d,correct_answer,difficulty',
        'Security,"Which header binds client request deduplication?",X-Id,Idempotency-Key,X-Custom,None,B,medium',
    ]);
    $csvFile = UploadedFile::fake()->createWithContent('questions.csv', $csvContent);

    $this->withHeaders(spaHeaders())->post('/api/v1/admin/questions/import', [
        'file' => $csvFile,
        'dry_run' => '1',
    ], ['Accept' => 'application/json'])
        ->assertOk()
        ->assertJsonPath('data.valid_count', 1);

    $csvFileCommit = UploadedFile::fake()->createWithContent('questions.csv', $csvContent);
    $this->withHeaders(spaHeaders())->post('/api/v1/admin/questions/import', [
        'file' => $csvFileCommit,
        'dry_run' => '0',
    ], ['Accept' => 'application/json'])
        ->assertCreated()
        ->assertJsonPath('data.imported_count', 1);
});

test('Idempotency-Key middleware replays identical mutations and rejects payload conflicts', function (): void {
    $admin = User::factory()->admin()->create();
    $this->actingAs($admin, 'web');

    $key = 'req-category-dedup-001';
    $payload = ['name' => 'Distributed Systems', 'description' => 'Consensus and replication'];

    // Invalid key format rejected with 422
    $this->withHeaders([...spaHeaders(), 'Idempotency-Key' => 'bad key with spaces!'])
        ->postJson('/api/v1/admin/categories', $payload)
        ->assertStatus(422)
        ->assertJsonPath('code', 'VALIDATION_FAILED');

    // First call creates the category cleanly
    $first = $this->withHeaders([...spaHeaders(), 'Idempotency-Key' => $key])
        ->postJson('/api/v1/admin/categories', $payload)
        ->assertCreated();
    $firstId = $first->json('data.category.id');

    // Identical retry replays exact response with X-Idempotent-Replay header and no duplicate DB row
    $replay = $this->withHeaders([...spaHeaders(), 'Idempotency-Key' => $key])
        ->postJson('/api/v1/admin/categories', $payload)
        ->assertCreated()
        ->assertHeader('X-Idempotent-Replay', 'true');
    expect($replay->json('data.category.id'))->toBe($firstId)
        ->and(Category::query()->where('name', 'Distributed Systems')->count())->toBe(1);

    // Reusing the same Idempotency-Key with a different payload returns 409 IDEMPOTENCY_CONFLICT
    $this->withHeaders([...spaHeaders(), 'Idempotency-Key' => $key])
        ->postJson('/api/v1/admin/categories', ['name' => 'Different Category'])
        ->assertStatus(409)
        ->assertJsonPath('code', 'IDEMPOTENCY_CONFLICT');
});

test('admin can list active attempts, void an in-progress attempt with sudo, and inspect student profile', function (): void {
    $admin = User::factory()->admin()->create(['password' => 'AdminPass123']);
    $student = User::factory()->create();
    $cat = Category::factory()->create();
    $q = Question::factory()->create(['category_id' => $cat->id, 'created_by' => $admin->id]);
    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Active Governance Exam',
        'duration_minutes' => 30,
        'questions' => [['question_public_id' => $q->public_id, 'marks' => 1]],
    ], $admin);
    app(ExamPublicationService::class)->publish($exam, $admin);

    $started = app(AttemptStartService::class)->startOrResume($student, $exam);
    $attempt = $started['attempt'];

    $this->actingAs($admin, 'web');

    // Student profile endpoint returns student standing and excludes admins
    $this->withHeaders(spaHeaders())->getJson("/api/v1/admin/students/{$student->public_id}")
        ->assertOk()
        ->assertJsonPath('data.student.id', $student->public_id);
    $this->withHeaders(spaHeaders())->getJson("/api/v1/admin/students/{$admin->public_id}")
        ->assertStatus(404);

    // Attempts listing endpoint surfaces active in_progress attempt
    $attemptsRes = $this->withHeaders(spaHeaders())->getJson('/api/v1/admin/attempts?status=in_progress')
        ->assertOk();
    expect($attemptsRes->json('data.attempts.0.id'))->toBe($attempt->public_id);

    // Voiding requires sudo elevation
    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/attempts/{$attempt->public_id}/void", [
        'reason' => 'Proctor terminated stale session',
    ])->assertStatus(403)->assertJsonPath('code', 'SUDO_REQUIRED');

    $this->withHeaders(spaHeaders())->postJson('/api/v1/me/confirm-access', [
        'password' => 'AdminPass123',
    ])->assertOk();

    $this->withHeaders([...spaHeaders(), 'Idempotency-Key' => 'void-attempt-test-001'])
        ->postJson("/api/v1/admin/attempts/{$attempt->public_id}/void", [
            'reason' => 'Proctor terminated stale session',
        ])
        ->assertOk()
        ->assertJsonPath('data.attempt.status', AttemptStatus::Voided->value);

    expect(ExamAttempt::query()->whereKey($attempt->id)->value('status'))->toBe(AttemptStatus::Voided);
});

test('registration with email verification enabled does not auto-login unverified session', function (): void {
    config()->set('oes.email_verification_required', true);

    $response = $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/register', [
        'name' => 'Pending Student',
        'email' => 'pending@example.com',
        'password' => 'StrongPass123', // gitleaks:allow
        'password_confirmation' => 'StrongPass123', // gitleaks:allow
    ]);

    $response->assertCreated()
        ->assertJsonPath('data.user', null)
        ->assertJsonPath('data.verification_required', true);

    $user = User::query()->where('email', 'pending@example.com')->firstOrFail();
    expect($user->status)->toBe(AccountStatus::PendingVerification);

    // Verify no authenticated session was established for the unverified user
    $this->withHeaders(spaHeaders())->getJson('/api/v1/me')->assertStatus(401);
});
