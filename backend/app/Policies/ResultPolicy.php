<?php

namespace App\Policies;

use App\Models\Result;
use App\Models\User;

final class ResultPolicy
{
    public function view(User $user, Result $result): bool
    {
        return $user->isAdmin() || $result->user_id === $user->id;
    }
}
