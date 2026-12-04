<?php

namespace App\Domain\Attempts;

use App\Enums\AttemptStatus;
use App\Exceptions\DomainException;
use App\Models\AttemptAnswer;
use App\Models\AttemptQuestion;
use App\Models\ExamAttempt;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class AnswerService
{
    public function __construct(
        private readonly DeadlinePolicy $deadlinePolicy,
        private readonly AttemptLeaseService $leaseService,
    ) {}

    /**
     * Persist or clear a student's MCQ selection with lease verification, deadline grace, and revision control.
     */
    public function saveAnswer(
        ExamAttempt $attempt,
        AttemptQuestion $attemptQuestion,
        ?string $selectedOption,
        int $baseRevision,
        ?string $leaseToken,
    ): AttemptAnswer {
        if ($attemptQuestion->attempt_id !== $attempt->id) {
            throw new DomainException('Question does not belong to this attempt.', 'NOT_FOUND', 404);
        }

        $normalizedOption = $selectedOption !== null ? strtoupper(trim($selectedOption)) : null;
        if ($normalizedOption === '') {
            $normalizedOption = null;
        }

        return DB::transaction(function () use ($attempt, $attemptQuestion, $normalizedOption, $baseRevision, $leaseToken): AttemptAnswer {
            /** @var ExamAttempt $lockedAttempt */
            $lockedAttempt = ExamAttempt::query()->whereKey($attempt->id)->lockForUpdate()->firstOrFail();

            if ($lockedAttempt->status !== AttemptStatus::InProgress) {
                throw new DomainException(
                    'Answers cannot be modified after the examination is finalized.',
                    'ATTEMPT_FINALIZED',
                    409,
                );
            }

            $now = CarbonImmutable::now('UTC');
            if (! $this->deadlinePolicy->isAnswerSaveAllowed($now, $lockedAttempt->expires_at->toImmutable())) {
                throw new DomainException(
                    'The examination time limit has expired.',
                    'ATTEMPT_EXPIRED',
                    409,
                );
            }

            $this->leaseService->assertValidLease($lockedAttempt, $leaseToken);

            /** @var AttemptAnswer|null $answer */
            $answer = AttemptAnswer::query()
                ->where('attempt_question_id', $attemptQuestion->id)
                ->lockForUpdate()
                ->first();

            if ($answer === null) {
                if ($baseRevision !== 0) {
                    throw new DomainException(
                        'Answer state is out of sync.',
                        'ANSWER_CONFLICT',
                        409,
                        [
                            'current_selected_option' => null,
                            'current_revision' => 0,
                        ],
                    );
                }

                $answer = new AttemptAnswer;
                $answer->forceFill([
                    'attempt_question_id' => $attemptQuestion->id,
                    'selected_option' => $normalizedOption,
                    'revision' => 1,
                    'answered_at' => $now,
                ])->save();

                return $answer;
            }

            // Idempotent replay: same client retry after network drop.
            if ($baseRevision === $answer->revision - 1 && $answer->selected_option === $normalizedOption) {
                return $answer;
            }

            if ($baseRevision !== $answer->revision) {
                throw new DomainException(
                    'A newer answer was already saved on the server.',
                    'ANSWER_CONFLICT',
                    409,
                    [
                        'current_selected_option' => $answer->selected_option,
                        'current_revision' => $answer->revision,
                    ],
                );
            }

            $answer->forceFill([
                'selected_option' => $normalizedOption,
                'revision' => $answer->revision + 1,
                'answered_at' => $now,
            ])->save();

            return $answer;
        });
    }
}
