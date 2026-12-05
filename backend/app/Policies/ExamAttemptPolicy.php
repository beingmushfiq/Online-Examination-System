<?php

namespace App\Policies;

use App\Models\ExamAttempt;
use App\Models\User;

final class ExamAttemptPolicy
{
    public function view(User $user, ExamAttempt $attempt): bool
    {
        return $user->isAdmin() || $attempt->user_id === $user->id;
    }

    public function mutateAsStudent(User $user, ExamAttempt $attempt): bool
    {
        return $user->isStudent() && $attempt->user_id === $user->id;
    }

    public function manageAny(User $user): bool
    {
        return $user->isAdmin();
    }

    public function void(User $user, ExamAttempt $attempt): bool
    {
        return $user->isAdmin();
    }
}
