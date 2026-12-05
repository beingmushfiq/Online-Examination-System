<?php

namespace App\Providers;

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        ResetPassword::createUrlUsing(function (User $user, string $token): string {
            $frontendUrl = (string) config('oes.frontend_url', 'http://localhost:5173');

            return sprintf(
                '%s/reset-password?token=%s&email=%s',
                $frontendUrl,
                urlencode($token),
                urlencode($user->email),
            );
        });

        RateLimiter::for('api', function (Request $request): Limit {
            /** @var User|null $user */
            $user = $request->user();
            $key = $user !== null ? $user->public_id : (string) $request->ip();

            return Limit::perMinute(180)->by($key);
        });

        RateLimiter::for('login', function (Request $request): Limit {
            $email = is_string($request->input('email')) ? mb_strtolower(trim($request->input('email'))) : '';

            return Limit::perMinute(10)->by($email.'|'.$request->ip());
        });

        RateLimiter::for('register', function (Request $request): Limit {
            return Limit::perHour(10)->by((string) $request->ip());
        });

        RateLimiter::for('mfa-challenge', function (Request $request): Limit {
            return Limit::perMinutes(15, 5)->by($request->session()->getId().'|'.$request->ip());
        });

        RateLimiter::for('password-reset', function (Request $request): array {
            $email = is_string($request->input('email')) ? mb_strtolower(trim($request->input('email'))) : '';

            return [
                Limit::perHour(5)->by('ip:'.$request->ip()),
                Limit::perHour(3)->by('email:'.$email),
            ];
        });

        RateLimiter::for('sudo', function (Request $request): Limit {
            /** @var User|null $user */
            $user = $request->user();
            $key = $user !== null ? $user->public_id : (string) $request->ip();

            return Limit::perMinutes(15, 10)->by($key);
        });

        RateLimiter::for('answer-save', function (Request $request): Limit {
            $attemptKey = (string) $request->route('attempt', 'unknown');
            /** @var User|null $user */
            $user = $request->user();
            $userKey = $user !== null ? $user->public_id : (string) $request->ip();

            return Limit::perMinute(120)->by($userKey.'|'.$attemptKey);
        });
    }
}
