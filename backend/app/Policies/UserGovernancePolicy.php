<?php

namespace App\Policies;

use App\Models\User;

final class UserGovernancePolicy
{
    public function viewStudents(User $actor): bool
    {
        return $actor->isAdmin();
    }

    public function viewStudent(User $actor, User $target): bool
    {
        return $actor->isAdmin() && $target->isStudent();
    }

    public function manageStudentStanding(User $actor, User $target): bool
    {
        return $actor->isAdmin() && $target->isStudent() && $actor->id !== $target->id;
    }

    public function manageAdmins(User $actor): bool
    {
        return $actor->isAdmin();
    }
}
