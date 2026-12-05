<?php

namespace App\Policies;

use App\Models\Question;
use App\Models\User;

final class QuestionPolicy
{
    public function manageAny(User $user): bool
    {
        return $user->isAdmin();
    }

    public function manage(User $user, Question $question): bool
    {
        return $user->isAdmin();
    }
}
