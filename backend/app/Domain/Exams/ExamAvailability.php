<?php

namespace App\Domain\Exams;

use App\Enums\ExamStatus;
use App\Models\Exam;
use Carbon\CarbonImmutable;

final class ExamAvailability
{
    public function resolveState(Exam $exam, CarbonImmutable $now): string
    {
        if ($exam->status === ExamStatus::Draft) {
            return 'draft';
        }
        if ($exam->status === ExamStatus::Closed) {
            return 'closed';
        }
        if ($exam->status === ExamStatus::Archived) {
            return 'archived';
        }

        if ($exam->current_version_id === null) {
            return 'draft';
        }

        if ($exam->available_from !== null && $now->lessThan($exam->available_from->toImmutable())) {
            return 'scheduled';
        }

        if ($exam->available_until !== null && $now->greaterThanOrEqualTo($exam->available_until->toImmutable())) {
            return 'window_ended';
        }

        return 'available';
    }

    public function canStart(Exam $exam, CarbonImmutable $now): bool
    {
        return $this->resolveState($exam, $now) === 'available';
    }

    public function hasWindowEnded(Exam $exam, CarbonImmutable $now): bool
    {
        if (in_array($exam->status, [ExamStatus::Closed, ExamStatus::Archived], true)) {
            return true;
        }

        return $exam->available_until !== null
            && $now->greaterThanOrEqualTo($exam->available_until->toImmutable());
    }
}
