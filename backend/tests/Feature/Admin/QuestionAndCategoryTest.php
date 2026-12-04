<?php

use App\Enums\QuestionStatus;
use App\Models\Category;
use App\Models\Question;
use App\Models\User;

test('admin manages categories and cannot delete category with existing questions', function (): void {
    $admin = User::factory()->admin()->create();
    $this->actingAs($admin, 'web');

    $create = $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/categories', [
        'name' => 'Operating Systems',
        'description' => 'Processes, scheduling, and virtual memory',
    ])->assertCreated();

    $catId = $create->json('data.category.id');

    $this->withHeaders(spaHeaders())->putJson("/api/v1/admin/categories/{$catId}", [
        'name' => 'Operating Systems & Kernel',
    ])->assertOk()->assertJsonPath('data.category.name', 'Operating Systems & Kernel');

    $category = Category::query()->where('public_id', $catId)->firstOrFail();
    Question::factory()->create(['category_id' => $category->id, 'created_by' => $admin->id]);

    $this->withHeaders(spaHeaders())->deleteJson("/api/v1/admin/categories/{$catId}")
        ->assertStatus(409)
        ->assertJsonPath('code', 'INVALID_STATE_TRANSITION');
});

test('admin creates, filters, updates, archives, restores, and safely deletes questions', function (): void {
    $admin = User::factory()->admin()->create();
    $category = Category::factory()->create();
    $this->actingAs($admin, 'web');

    $created = $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/questions', [
        'category_id' => $category->public_id,
        'question_text' => 'Which algorithm finds shortest paths in graphs with non-negative weights?',
        'option_a' => 'Dijkstra',
        'option_b' => 'DFS',
        'option_c' => 'Kruskal',
        'option_d' => 'Prim',
        'correct_answer' => 'A',
        'difficulty' => 'medium',
    ])->assertCreated()
        ->assertJsonPath('data.question.correct_answer', 'A');

    $qId = $created->json('data.question.id');

    $this->withHeaders(spaHeaders())->getJson('/api/v1/admin/questions?difficulty=medium&search=Dijkstra')
        ->assertOk()
        ->assertJsonCount(1, 'data.questions');

    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/questions/{$qId}/archive")
        ->assertOk()
        ->assertJsonPath('data.question.status', QuestionStatus::Archived->value);

    $this->withHeaders(spaHeaders())->postJson("/api/v1/admin/questions/{$qId}/restore")
        ->assertOk()
        ->assertJsonPath('data.question.status', QuestionStatus::Active->value);

    // Unreferenced question can be deleted cleanly
    $this->withHeaders(spaHeaders())->deleteJson("/api/v1/admin/questions/{$qId}")
        ->assertOk();

    expect(Question::query()->where('public_id', $qId)->exists())->toBeFalse();
});
