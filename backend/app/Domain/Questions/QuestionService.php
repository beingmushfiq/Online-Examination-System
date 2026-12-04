<?php

namespace App\Domain\Questions;

use App\Domain\Audit\AuditLogger;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\Difficulty;
use App\Enums\QuestionStatus;
use App\Exceptions\DomainException;
use App\Models\Category;
use App\Models\Question;
use App\Models\User;

final class QuestionService
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  array{
     *   category_id: int,
     *   question_text: string,
     *   option_a: string,
     *   option_b: string,
     *   option_c: string,
     *   option_d: string,
     *   correct_answer: string,
     *   explanation?: string|null,
     *   difficulty: Difficulty|string,
     *   status?: QuestionStatus|string
     * }  $data
     */
    public function create(array $data, User $actor): Question
    {
        $status = $data['status'] ?? QuestionStatus::Active;
        if (is_string($status)) {
            $status = QuestionStatus::from($status);
        }

        $difficulty = $data['difficulty'] instanceof Difficulty
            ? $data['difficulty']
            : Difficulty::from($data['difficulty']);

        $question = Question::create([
            'category_id' => $data['category_id'],
            'question_text' => trim($data['question_text']),
            'option_a' => trim($data['option_a']),
            'option_b' => trim($data['option_b']),
            'option_c' => trim($data['option_c']),
            'option_d' => trim($data['option_d']),
            'correct_answer' => strtoupper(trim($data['correct_answer'])),
            'explanation' => isset($data['explanation']) ? trim($data['explanation']) : null,
            'difficulty' => $difficulty,
            'status' => $status,
            'created_by' => $actor->id,
            'updated_by' => $actor->id,
        ]);

        $this->auditLogger->record(
            AuditAction::QuestionCreated,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'question',
            targetPublicId: $question->public_id,
            metadata: ['difficulty' => $difficulty->value, 'status' => $status->value],
        );

        return $question->load('category');
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function update(Question $question, array $data, User $actor): Question
    {
        $updates = ['updated_by' => $actor->id];

        foreach (['category_id', 'question_text', 'option_a', 'option_b', 'option_c', 'option_d', 'explanation', 'difficulty', 'status'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = is_string($data[$field]) ? trim($data[$field]) : $data[$field];
            }
        }

        if (isset($data['correct_answer']) && is_string($data['correct_answer'])) {
            $updates['correct_answer'] = strtoupper(trim($data['correct_answer']));
        }

        if (isset($updates['status'])) {
            $nextStatus = $updates['status'] instanceof QuestionStatus
                ? $updates['status']
                : QuestionStatus::from((string) $updates['status']);

            if ($nextStatus !== $question->status && ! $question->status->canTransitionTo($nextStatus)) {
                throw new DomainException(
                    "Cannot transition question from {$question->status->value} to {$nextStatus->value}.",
                    'INVALID_STATE_TRANSITION',
                    409,
                );
            }
            $updates['status'] = $nextStatus;
        }

        $question->update($updates);

        $this->auditLogger->record(
            AuditAction::QuestionUpdated,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'question',
            targetPublicId: $question->public_id,
        );

        return $question->fresh(['category']) ?? $question;
    }

    public function archive(Question $question, User $actor): Question
    {
        if ($question->status === QuestionStatus::Archived) {
            return $question;
        }

        $question->update([
            'status' => QuestionStatus::Archived,
            'updated_by' => $actor->id,
        ]);

        $this->auditLogger->record(
            AuditAction::QuestionArchived,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'question',
            targetPublicId: $question->public_id,
        );

        return $question->fresh(['category']) ?? $question;
    }

    public function restore(Question $question, User $actor): Question
    {
        if ($question->status === QuestionStatus::Active) {
            return $question;
        }

        $question->update([
            'status' => QuestionStatus::Active,
            'updated_by' => $actor->id,
        ]);

        $this->auditLogger->record(
            AuditAction::QuestionRestored,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'question',
            targetPublicId: $question->public_id,
        );

        return $question->fresh(['category']) ?? $question;
    }

    /**
     * Hard-delete only when unreferenced by any exam version; otherwise reject with guidance to archive.
     */
    public function deleteOrReject(Question $question, User $actor): void
    {
        if ($question->versionUsages()->exists()) {
            throw new DomainException(
                'This question is referenced by examination versions and cannot be deleted. Archive it instead to preserve historical integrity.',
                'INVALID_STATE_TRANSITION',
                409,
            );
        }

        $publicId = $question->public_id;
        $question->delete();

        $this->auditLogger->record(
            AuditAction::QuestionDeleted,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'question',
            targetPublicId: $publicId,
        );
    }

    public function resolveCategoryByPublicId(string $publicId): Category
    {
        return Category::query()->where('public_id', $publicId)->firstOrFail();
    }
}
