<?php

namespace App\Domain\Exams;

use App\Domain\Audit\AuditLogger;
use App\Domain\Scoring\ScoreCalculator;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\ExamStatus;
use App\Enums\ExamVersionStatus;
use App\Enums\QuestionStatus;
use App\Enums\ResultReleasePolicy;
use App\Exceptions\DomainException;
use App\Models\Exam;
use App\Models\ExamVersion;
use App\Models\ExamVersionQuestion;
use App\Models\Question;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class ExamDraftService
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
        private readonly ScoreCalculator $scoreCalculator,
    ) {}

    /**
     * Create a new Exam with version 1 in draft state.
     *
     * @param  array<string, mixed>  $data
     */
    public function createExam(array $data, User $actor): Exam
    {
        return DB::transaction(function () use ($data, $actor): Exam {
            $title = trim((string) $data['title']);
            $exam = new Exam;
            $exam->slug = $this->uniqueSlug($title);
            $exam->status = ExamStatus::Draft;
            $exam->available_from = $data['available_from'] ?? null;
            $exam->available_until = $data['available_until'] ?? null;
            $exam->hard_cutoff = (bool) ($data['hard_cutoff'] ?? true);
            $exam->max_attempts = (int) ($data['max_attempts'] ?? 1);
            $exam->created_by = $actor->id;
            $exam->save();

            $version = new ExamVersion([
                'exam_id' => $exam->id,
                'version_number' => 1,
                'title' => $title,
                'description' => $data['description'] ?? null,
                'instructions' => $data['instructions'] ?? null,
                'duration_minutes' => (int) ($data['duration_minutes'] ?? 30),
                'total_marks' => '0.00',
                'pass_marks' => $this->scoreCalculator->formatCents($this->scoreCalculator->toCents($data['pass_marks'] ?? 0)),
                'shuffle_questions' => (bool) ($data['shuffle_questions'] ?? false),
                'shuffle_options' => (bool) ($data['shuffle_options'] ?? false),
                'negative_marking_enabled' => (bool) ($data['negative_marking_enabled'] ?? false),
                'score_floor_zero' => (bool) ($data['score_floor_zero'] ?? true),
                'result_release_policy' => $data['result_release_policy'] ?? ResultReleasePolicy::Immediate,
                'show_score_after_submission' => (bool) ($data['show_score_after_submission'] ?? true),
                'show_correct_answers' => (bool) ($data['show_correct_answers'] ?? false),
            ]);
            $version->status = ExamVersionStatus::Draft;
            $version->save();

            if (isset($data['questions']) && is_array($data['questions'])) {
                $this->syncDraftQuestions($version, $data['questions']);
            }

            $this->auditLogger->record(
                AuditAction::ExamCreated,
                AuditOutcome::Success,
                actor: $actor,
                targetType: 'exam',
                targetPublicId: $exam->public_id,
                metadata: ['version' => 1],
            );

            return $exam->fresh(['currentVersion', 'versions.versionQuestions.question.category']) ?? $exam;
        });
    }

    /**
     * Get the single draft version for an exam, or clone the current published version into a new draft.
     */
    public function getOrCreateDraft(Exam $exam, User $actor): ExamVersion
    {
        if ($exam->status === ExamStatus::Archived) {
            throw new DomainException('Archived examinations cannot be edited.', 'INVALID_STATE_TRANSITION', 409);
        }

        return DB::transaction(function () use ($exam, $actor): ExamVersion {
            /** @var ExamVersion|null $existingDraft */
            $existingDraft = $exam->versions()
                ->where('status', ExamVersionStatus::Draft->value)
                ->lockForUpdate()
                ->first();

            if ($existingDraft !== null) {
                return $existingDraft->load('versionQuestions.question.category');
            }

            /** @var ExamVersion|null $source */
            $source = $exam->currentVersion()->with('versionQuestions')->first()
                ?? $exam->versions()->with('versionQuestions')->first();

            $nextVersionNumber = ((int) $exam->versions()->max('version_number')) + 1;

            $draft = new ExamVersion([
                'exam_id' => $exam->id,
                'version_number' => $nextVersionNumber,
                'title' => $source !== null ? $source->title : 'Untitled Examination',
                'description' => $source !== null ? $source->description : null,
                'instructions' => $source !== null ? $source->instructions : null,
                'duration_minutes' => $source !== null ? $source->duration_minutes : 30,
                'total_marks' => $source !== null ? $source->total_marks : '0.00',
                'pass_marks' => $source !== null ? $source->pass_marks : '0.00',
                'shuffle_questions' => $source !== null ? $source->shuffle_questions : false,
                'shuffle_options' => $source !== null ? $source->shuffle_options : false,
                'negative_marking_enabled' => $source !== null ? $source->negative_marking_enabled : false,
                'score_floor_zero' => $source !== null ? $source->score_floor_zero : true,
                'result_release_policy' => $source !== null ? $source->result_release_policy : ResultReleasePolicy::Immediate,
                'show_score_after_submission' => $source !== null ? $source->show_score_after_submission : true,
                'show_correct_answers' => $source !== null ? $source->show_correct_answers : false,
            ]);
            $draft->status = ExamVersionStatus::Draft;
            $draft->save();

            if ($source !== null) {
                foreach ($source->versionQuestions as $vq) {
                    ExamVersionQuestion::create([
                        'exam_version_id' => $draft->id,
                        'question_id' => $vq->question_id,
                        'sort_order' => $vq->sort_order,
                        'marks' => $vq->marks,
                        'negative_marks' => $vq->negative_marks,
                    ]);
                }
            }

            $this->auditLogger->record(
                AuditAction::ExamDraftUpdated,
                AuditOutcome::Success,
                actor: $actor,
                targetType: 'exam',
                targetPublicId: $exam->public_id,
                metadata: ['created_draft_version' => $nextVersionNumber],
            );

            return $draft->load('versionQuestions.question.category');
        });
    }

    /**
     * Update draft metadata and/or question list without mutating any published version.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateDraft(Exam $exam, array $data, User $actor): ExamVersion
    {
        return DB::transaction(function () use ($exam, $data, $actor): ExamVersion {
            $draft = $this->getOrCreateDraft($exam, $actor);

            $updates = [];
            foreach ([
                'title',
                'description',
                'instructions',
                'duration_minutes',
                'shuffle_questions',
                'shuffle_options',
                'negative_marking_enabled',
                'score_floor_zero',
                'result_release_policy',
                'show_score_after_submission',
                'show_correct_answers',
            ] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = is_string($data[$field]) ? trim($data[$field]) : $data[$field];
                }
            }

            if (array_key_exists('pass_marks', $data)) {
                $updates['pass_marks'] = $this->scoreCalculator->formatCents(
                    $this->scoreCalculator->toCents($data['pass_marks'])
                );
            }

            if ($updates !== []) {
                $draft->update($updates);
            }

            if (isset($data['questions']) && is_array($data['questions'])) {
                $this->syncDraftQuestions($draft, $data['questions']);
            } else {
                $this->recalculateDraftTotalMarks($draft);
            }

            $this->auditLogger->record(
                AuditAction::ExamDraftUpdated,
                AuditOutcome::Success,
                actor: $actor,
                targetType: 'exam',
                targetPublicId: $exam->public_id,
                metadata: ['version' => $draft->version_number],
            );

            return $draft->fresh(['versionQuestions.question.category']) ?? $draft;
        });
    }

    /**
     * @param  list<array{question_public_id: string, marks?: string|int|float, negative_marks?: string|int|float}>  $items
     */
    private function syncDraftQuestions(ExamVersion $draft, array $items): void
    {
        if ($draft->status !== ExamVersionStatus::Draft) {
            throw new DomainException('Cannot modify questions on a non-draft exam version.', 'INVALID_STATE_TRANSITION', 409);
        }

        $publicIds = array_map(static fn (array $item): string => $item['question_public_id'], $items);
        if (count($publicIds) !== count(array_unique($publicIds))) {
            throw new DomainException('Duplicate questions are not allowed within the same examination.', 'VALIDATION_FAILED', 422);
        }

        $questionsByPublicId = Question::query()
            ->whereIn('public_id', $publicIds)
            ->get()
            ->keyBy('public_id');

        ExamVersionQuestion::query()->where('exam_version_id', $draft->id)->delete();

        $totalCents = 0;
        $order = 1;
        foreach ($items as $item) {
            /** @var Question|null $question */
            $question = $questionsByPublicId->get($item['question_public_id']);
            if ($question === null) {
                throw new DomainException("Question '{$item['question_public_id']}' not found.", 'NOT_FOUND', 404);
            }
            if ($question->status !== QuestionStatus::Active) {
                throw new DomainException(
                    "Only active questions can be attached to an examination (question {$question->public_id} is {$question->status->value}).",
                    'INVALID_STATE_TRANSITION',
                    422,
                );
            }

            $marksCents = $this->scoreCalculator->toCents($item['marks'] ?? 1);
            $negCents = $this->scoreCalculator->toCents($item['negative_marks'] ?? 0);

            if ($marksCents < 1) {
                throw new DomainException('Question marks must be at least 0.01.', 'VALIDATION_FAILED', 422);
            }
            if ($negCents < 0 || $negCents > $marksCents) {
                throw new DomainException('Negative marks must be between 0 and question marks.', 'VALIDATION_FAILED', 422);
            }

            ExamVersionQuestion::create([
                'exam_version_id' => $draft->id,
                'question_id' => $question->id,
                'sort_order' => $order++,
                'marks' => $this->scoreCalculator->formatCents($marksCents),
                'negative_marks' => $this->scoreCalculator->formatCents($negCents),
            ]);

            $totalCents += $marksCents;
        }

        $draft->update([
            'total_marks' => $this->scoreCalculator->formatCents($totalCents),
        ]);
    }

    private function recalculateDraftTotalMarks(ExamVersion $draft): void
    {
        $totalCents = 0;
        foreach ($draft->versionQuestions()->get() as $vq) {
            $totalCents += $this->scoreCalculator->toCents($vq->marks);
        }

        $draft->update([
            'total_marks' => $this->scoreCalculator->formatCents($totalCents),
        ]);
    }

    private function uniqueSlug(string $title): string
    {
        $base = Str::slug($title);
        $base = $base !== '' ? Str::limit($base, 140, '') : 'examination';
        $slug = $base;
        $suffix = 2;

        while (Exam::query()->where('slug', $slug)->exists()) {
            $slug = "{$base}-{$suffix}";
            $suffix++;
        }

        return $slug;
    }
}
