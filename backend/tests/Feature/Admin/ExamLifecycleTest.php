<?php

use App\Enums\ExamStatus;
use App\Enums\ExamVersionStatus;
use App\Exceptions\ImmutableVersionException;
use App\Models\Category;
use App\Models\Exam;
use App\Models\ExamVersion;
use App\Models\Question;
use App\Models\User;

test('admin creates draft exam, rejects invalid publication, publishes valid exam, and creates v2 draft on edit', function (): void {
    $admin = User::factory()->admin()->create();
    $cat = Category::factory()->create();
    $q1 = Question::factory()->create(['category_id' => $cat->id, 'created_by' => $admin->id, 'correct_answer' => 'A']);
    $q2 = Question::factory()->create(['category_id' => $cat->id, 'created_by' => $admin->id, 'correct_answer' => 'B']);
    $archivedQ = Question::factory()->archived()->create(['category_id' => $cat->id, 'created_by' => $admin->id]);

    $this->actingAs($admin, 'web');

    // Empty exam cannot be published
    $emptyCreate = $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/exams', [
        'title' => 'Empty Exam',
        'duration_minutes' => 30,
    ])->assertCreated();

    $emptyId = $emptyCreate->json('data.exam.id');
    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/exams/{$emptyId}/publish")
        ->assertStatus(422);

    // Archived question rejected from draft attachment
    $this->withHeaders(spaHeaders())->putJson("/api/v1/admin/exams/{$emptyId}/draft", [
        'questions' => [['question_public_id' => $archivedQ->public_id, 'marks' => 1]],
    ])->assertStatus(422);

    // Attach valid questions and publish v1
    $this->withHeaders(spaHeaders())->putJson("/api/v1/admin/exams/{$emptyId}/draft", [
        'title' => 'Algorithms Midterm',
        'duration_minutes' => 45,
        'pass_marks' => 2.00,
        'questions' => [
            ['question_public_id' => $q1->public_id, 'marks' => 2.00],
            ['question_public_id' => $q2->public_id, 'marks' => 2.00],
        ],
    ])->assertOk();

    $pub1 = $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/exams/{$emptyId}/publish")
        ->assertOk()
        ->assertJsonPath('data.exam.status', ExamStatus::Published->value)
        ->assertJsonPath('data.exam.current_version.version_number', 1)
        ->assertJsonPath('data.exam.current_version.total_marks', '4.00');

    // Referencing question in a published version blocks hard delete
    $this->withHeaders(spaHeaders())->deleteJson("/api/v1/admin/questions/{$q1->public_id}")
        ->assertStatus(409);

    // Direct mutation on published ExamVersion model must throw ImmutableVersionException
    $exam = Exam::query()->where('public_id', $emptyId)->firstOrFail();
    $v1 = ExamVersion::query()->findOrFail($exam->current_version_id);
    expect(fn () => $v1->update(['title' => 'Mutated']))->toThrow(ImmutableVersionException::class);

    // Requesting draft on published exam creates v2 draft without altering v1
    $this->withHeaders(spaHeaders())->getJson("/api/v1/admin/exams/{$emptyId}/draft")
        ->assertOk()
        ->assertJsonPath('data.draft.version_number', 2)
        ->assertJsonPath('data.draft.status', ExamVersionStatus::Draft->value);

    $this->withHeaders(spaHeaders())->putJson("/api/v1/admin/exams/{$emptyId}/draft", [
        'title' => 'Algorithms Midterm (Revised)',
    ])->assertOk();

    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/exams/{$emptyId}/publish")
        ->assertOk()
        ->assertJsonPath('data.exam.current_version.version_number', 2)
        ->assertJsonPath('data.exam.current_version.title', 'Algorithms Midterm (Revised)');

    expect($v1->fresh()->status)->toBe(ExamVersionStatus::Superseded)
        ->and($v1->fresh()->title)->toBe('Algorithms Midterm');

    // Close, reopen, archive lifecycle
    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/exams/{$emptyId}/close")
        ->assertOk()->assertJsonPath('data.exam.status', ExamStatus::Closed->value);
    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/exams/{$emptyId}/reopen")
        ->assertOk()->assertJsonPath('data.exam.status', ExamStatus::Published->value);
    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/exams/{$emptyId}/archive")
        ->assertOk()->assertJsonPath('data.exam.status', ExamStatus::Archived->value);
});
