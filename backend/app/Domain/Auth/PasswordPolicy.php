<?php

namespace App\Domain\Auth;

use Illuminate\Validation\Rules\Password;

final class PasswordPolicy
{
    public static function rule(): Password
    {
        $minLength = (int) config('oes.password.min_length', 10);
        $rule = Password::min($minLength)->mixedCase()->numbers();

        if ((bool) config('oes.password.check_uncompromised', false)) {
            $rule->uncompromised();
        }

        return $rule;
    }
}
