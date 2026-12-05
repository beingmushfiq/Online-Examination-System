<?php

namespace App\Policies;

use App\Enums\ExamStatus;
use App\Models\Exam;
use App\Models\User;

final class ExamPolicy
{
    public function viewAsStudent(User $user, Exam $exam): bool
    {
        return $user->isStudent()
            && $exam->status !== ExamStatus::Draft
            && $exam->current_version_id !== null;
    }

    public function startAttempt(User $user, Exam $exam): bool
    {
        return $user->isStudent() && $exam->status === ExamStatus::Published;
    }

    public function manageAny(User $user): bool
    {
        return $user->isAdmin();
    }

    public function manage(User $user, Exam $exam): bool
    {
        return $user->isAdmin();
    }
}
