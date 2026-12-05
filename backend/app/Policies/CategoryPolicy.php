<?php

namespace App\Policies;

use App\Models\Category;
use App\Models\User;

final class CategoryPolicy
{
    public function manageAny(User $user): bool
    {
        return $user->isAdmin();
    }

    public function manage(User $user, Category $category): bool
    {
        return $user->isAdmin();
    }
}
