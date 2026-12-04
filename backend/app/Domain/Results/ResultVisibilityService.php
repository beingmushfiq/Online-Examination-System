<?php

namespace App\Domain\Results;

use App\Domain\Exams\ExamAvailability;
use App\Enums\ResultVisibility;
use App\Models\Exam;
use App\Models\ExamVersion;
use App\Models\Result;
use Carbon\CarbonImmutable;

final class ResultVisibilityService
{
    public function __construct(
        private readonly ExamAvailability $examAvailability,
    ) {}

    public function canViewScore(Result $result, ExamVersion $version): bool
    {
        return $result->visibility === ResultVisibility::Released
            && $version->show_score_after_submission;
    }

    public function canViewAnswerKey(
        Result $result,
        Exam $exam,
        ExamVersion $version,
        ?CarbonImmutable $now = null,
    ): bool {
        if ($result->visibility !== ResultVisibility::Released || ! $version->show_correct_answers) {
            return false;
        }

        return $this->examAvailability->hasWindowEnded($exam, $now ?? CarbonImmutable::now('UTC'));
    }
}
