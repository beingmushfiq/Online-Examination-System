<?php

namespace App\Http\Middleware;

use App\Domain\Audit\AuditLogger;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Http\ApiResponse;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class EnsureRole
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    public function handle(Request $request, Closure $next, string $role): Response
    {
        /** @var User|null $user */
        $user = $request->user();

        if ($user === null) {
            return ApiResponse::error('Unauthenticated.', 'UNAUTHENTICATED', 401, request: $request);
        }

        if ($user->role->value !== $role) {
            $this->auditLogger->record(
                AuditAction::AuthorizationDenied,
                AuditOutcome::Denied,
                actor: $user,
                metadata: [
                    'required_role' => $role,
                    'path' => $request->path(),
                    'method' => $request->method(),
                ],
                request: $request,
            );

            return ApiResponse::error(
                'You do not have permission to access this resource.',
                'FORBIDDEN',
                403,
                request: $request,
            );
        }

        return $next($request);
    }
}
