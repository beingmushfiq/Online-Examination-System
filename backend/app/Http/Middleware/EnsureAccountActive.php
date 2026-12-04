<?php

namespace App\Http\Middleware;

use App\Enums\AccountStatus;
use App\Http\ApiResponse;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

final class EnsureAccountActive
{
    public function handle(Request $request, Closure $next): Response
    {
        /** @var User|null $user */
        $user = $request->user();

        if ($user !== null && ! $user->status->canAuthenticate()) {
            Auth::guard('web')->logout();
            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }

            $code = match ($user->status) {
                AccountStatus::Suspended => 'ACCOUNT_SUSPENDED',
                AccountStatus::Deactivated => 'ACCOUNT_DEACTIVATED',
                default => 'ACCOUNT_INACTIVE',
            };

            return ApiResponse::error(
                'Your account is not active.',
                $code,
                403,
                request: $request,
            );
        }

        return $next($request);
    }
}
