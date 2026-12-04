<?php

use App\Domain\Attempts\AttemptFinalizationService;
use App\Domain\Attempts\AttemptStartService;
use App\Domain\Exams\ExamDraftService;
use App\Domain\Exams\ExamPublicationService;
use App\Enums\FinalizationReason;
use App\Models\Category;
use App\Models\Exam;
use App\Models\Question;
use App\Models\User;

/**
 * Helper to create a published exam with one active question.
 *
 * @return array{admin: User, exam: Exam}
 */
function seedPublishedExam(): array
{
    $admin = User::factory()->admin()->create();
    $cat = Category::factory()->create();
    $q = Question::factory()->create(['category_id' => $cat->id, 'created_by' => $admin->id]);

    $exam = app(ExamDraftService::class)->createExam([
        'title' => 'Authz Exam',
        'duration_minutes' => 15,
        'questions' => [['question_public_id' => $q->public_id, 'marks' => 1]],
    ], $admin);
    app(ExamPublicationService::class)->publish($exam, $admin);

    return ['admin' => $admin, 'exam' => $exam];
}

test('guests receive 401 on all protected student and admin endpoints', function (): void {
    ['exam' => $exam] = seedPublishedExam();

    foreach ([
        ['GET', '/api/v1/student/dashboard'],
        ['GET', '/api/v1/student/exams'],
        ['POST', "/api/v1/student/exams/{$exam->public_id}/attempts"],
        ['GET', '/api/v1/student/attempts/01NONEXISTENT0000000000000'],
        ['GET', '/api/v1/student/results'],
        ['GET', '/api/v1/admin/dashboard'],
        ['GET', '/api/v1/admin/questions'],
        ['GET', '/api/v1/admin/exams'],
        ['GET', '/api/v1/admin/results'],
        ['GET', '/api/v1/admin/students'],
        ['GET', '/api/v1/admin/audit-logs'],
    ] as [$method, $uri]) {
        $this->json($method, $uri)->assertStatus(401);
    }
});

test('students receive 403 on another student records and all admin endpoints', function (): void {
    ['exam' => $exam] = seedPublishedExam();
    $alice = User::factory()->create();
    $bob = User::factory()->create();

    $started = app(AttemptStartService::class)->startOrResume($alice, $exam);
    $attempt = $started['attempt'];
    $aq = $attempt->attemptQuestions->firstOrFail();
    $result = app(AttemptFinalizationService::class)->finalize($attempt->id, FinalizationReason::Manual, $alice);

    $this->actingAs($bob, 'web');

    $this->withHeaders(spaHeaders())->getJson("/api/v1/student/attempts/{$attempt->public_id}")->assertStatus(403);
    $this->withHeaders(spaHeaders())->putJson("/api/v1/student/attempts/{$attempt->public_id}/answers/{$aq->public_id}", [
        'selected_option' => 'A',
        'base_revision' => 0,
    ])->assertStatus(403);
    $this->withHeaders(spaHeaders())->postJson("/api/v1/student/attempts/{$attempt->public_id}/submit")->assertStatus(403);
    $this->withHeaders(spaHeaders())->getJson("/api/v1/student/results/{$result->public_id}")->assertStatus(403);

    foreach ([
        ['GET', '/api/v1/admin/dashboard'],
        ['POST', '/api/v1/admin/categories'],
        ['GET', '/api/v1/admin/questions'],
        ['POST', '/api/v1/admin/exams'],
        ['GET', '/api/v1/admin/results'],
        ['GET', '/api/v1/admin/students'],
        ['GET', '/api/v1/admin/admins'],
        ['GET', '/api/v1/admin/audit-logs'],
    ] as [$method, $uri]) {
        $this->withHeaders(spaHeaders())->json($method, $uri)->assertStatus(403);
    }
});

test('admins receive 403 on student-only examination endpoints', function (): void {
    ['admin' => $admin, 'exam' => $exam] = seedPublishedExam();

    $this->actingAs($admin, 'web');
    $this->withHeaders(spaHeaders())->getJson('/api/v1/student/dashboard')->assertStatus(403);
    $this->withHeaders(spaHeaders())->postJson("/api/v1/student/exams/{$exam->public_id}/attempts")->assertStatus(403);
});
