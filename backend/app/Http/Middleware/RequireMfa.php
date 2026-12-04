<?php

namespace App\Http\Middleware;

use App\Http\ApiResponse;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class RequireMfa
{
    public function handle(Request $request, Closure $next): Response
    {
        /** @var User|null $user */
        $user = $request->user();

        if ($user !== null && $user->requiresMfa() && ! $user->hasMfaEnabled()) {
            return ApiResponse::error(
                'Multi-factor authentication enrollment is required for administrator accounts.',
                'MFA_ENROLLMENT_REQUIRED',
                403,
                request: $request,
            );
        }

        return $next($request);
    }
}
