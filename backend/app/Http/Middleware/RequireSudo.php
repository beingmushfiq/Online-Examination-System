<?php

namespace App\Http\Middleware;

use App\Domain\Auth\SudoModeService;
use App\Http\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class RequireSudo
{
    public function __construct(
        private readonly SudoModeService $sudoModeService,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (! $this->sudoModeService->isActive($request)) {
            return ApiResponse::error(
                'Please confirm your password to perform this sensitive action.',
                'SUDO_REQUIRED',
                403,
                request: $request,
            );
        }

        return $next($request);
    }
}
