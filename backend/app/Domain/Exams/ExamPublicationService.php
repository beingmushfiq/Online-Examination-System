<?php

namespace App\Domain\Exams;

use App\Domain\Audit\AuditLogger;
use App\Domain\Scoring\ScoreCalculator;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\ExamStatus;
use App\Enums\ExamVersionStatus;
use App\Enums\QuestionStatus;
use App\Exceptions\DomainException;
use App\Models\Exam;
use App\Models\ExamVersion;
use App\Models\ExamVersionQuestion;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class ExamPublicationService
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
        private readonly ScoreCalculator $scoreCalculator,
    ) {}

    public function publish(Exam $exam, User $actor): Exam
    {
        if ($exam->status === ExamStatus::Archived) {
            throw new DomainException('Archived examinations cannot be published.', 'INVALID_STATE_TRANSITION', 409);
        }

        return DB::transaction(function () use ($exam, $actor): Exam {
            /** @var Exam $lockedExam */
            $lockedExam = Exam::query()->whereKey($exam->id)->lockForUpdate()->firstOrFail();

            /** @var ExamVersion|null $draft */
            $draft = ExamVersion::query()
                ->where('exam_id', $lockedExam->id)
                ->where('status', ExamVersionStatus::Draft->value)
                ->lockForUpdate()
                ->first();

            if ($draft === null) {
                throw new DomainException('No draft version is available to publish.', 'INVALID_STATE_TRANSITION', 409);
            }

            $this->validatePublishable($lockedExam, $draft);

            $versionQuestions = ExamVersionQuestion::query()
                ->with(['question.category'])
                ->where('exam_version_id', $draft->id)
                ->orderBy('sort_order')
                ->get();

            $totalCents = 0;
            foreach ($versionQuestions as $vq) {
                $question = $vq->question;
                if ($question === null || $question->status !== QuestionStatus::Active) {
                    throw new DomainException(
                        'All questions in a published examination must be active.',
                        'VALIDATION_FAILED',
                        422,
                    );
                }

                $marksCents = $this->scoreCalculator->toCents($vq->marks);
                $negCents = $draft->negative_marking_enabled
                    ? $this->scoreCalculator->toCents($vq->negative_marks)
                    : 0;

                $vq->forceFill([
                    'negative_marks' => $this->scoreCalculator->formatCents($negCents),
                    'question_text_snapshot' => $question->question_text,
                    'option_a_snapshot' => $question->option_a,
                    'option_b_snapshot' => $question->option_b,
                    'option_c_snapshot' => $question->option_c,
                    'option_d_snapshot' => $question->option_d,
                    'correct_answer_snapshot' => $question->correct_answer,
                    'explanation_snapshot' => $question->explanation,
                    'category_name_snapshot' => $question->category?->name,
                    'difficulty_snapshot' => $question->difficulty,
                ])->save();

                $totalCents += $marksCents;
            }

            $passCents = $this->scoreCalculator->toCents($draft->pass_marks);
            if ($totalCents <= 0) {
                throw new DomainException('Examination total marks must be greater than zero.', 'VALIDATION_FAILED', 422);
            }
            if ($passCents < 0 || $passCents > $totalCents) {
                throw new DomainException('Pass marks must be between 0 and total marks.', 'VALIDATION_FAILED', 422);
            }

            // Supersede any previously published version cleanly.
            if ($lockedExam->current_version_id !== null) {
                /** @var ExamVersion|null $previous */
                $previous = ExamVersion::query()->whereKey($lockedExam->current_version_id)->first();
                if ($previous !== null && $previous->status === ExamVersionStatus::Published) {
                    ExamVersion::$allowStatusSupersede = true;
                    try {
                        $previous->status = ExamVersionStatus::Superseded;
                        $previous->save();
                    } finally {
                        ExamVersion::$allowStatusSupersede = false;
                    }
                }
            }

            $draft->forceFill([
                'total_marks' => $this->scoreCalculator->formatCents($totalCents),
                'status' => ExamVersionStatus::Published,
                'published_at' => now('UTC'),
                'published_by' => $actor->id,
            ])->save();

            $lockedExam->forceFill([
                'current_version_id' => $draft->id,
                'status' => ExamStatus::Published,
                'closed_at' => null,
            ])->save();

            $this->auditLogger->record(
                AuditAction::ExamPublished,
                AuditOutcome::Success,
                actor: $actor,
                targetType: 'exam',
                targetPublicId: $lockedExam->public_id,
                metadata: [
                    'version_number' => $draft->version_number,
                    'question_count' => $versionQuestions->count(),
                    'total_marks' => $draft->total_marks,
                ],
            );

            return $lockedExam->fresh(['currentVersion.versionQuestions', 'versions']) ?? $lockedExam;
        });
    }

    private function validatePublishable(Exam $exam, ExamVersion $draft): void
    {
        if (trim($draft->title) === '') {
            throw new DomainException('Examination title is required.', 'VALIDATION_FAILED', 422);
        }

        if ($draft->duration_minutes < 1 || $draft->duration_minutes > 600) {
            throw new DomainException('Examination duration must be between 1 and 600 minutes.', 'VALIDATION_FAILED', 422);
        }

        if ($exam->available_from !== null && $exam->available_until !== null && $exam->available_from->gte($exam->available_until)) {
            throw new DomainException('Availability start time must be earlier than end time.', 'VALIDATION_FAILED', 422);
        }

        if (! $draft->versionQuestions()->exists()) {
            throw new DomainException('Cannot publish an examination with no questions.', 'VALIDATION_FAILED', 422);
        }
    }
}
