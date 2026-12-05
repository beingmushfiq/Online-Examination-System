<?php

use App\Exceptions\DomainException;
use App\Http\ApiResponse;
use App\Http\Middleware\AssignRequestId;
use App\Http\Middleware\EnforceIdempotencyKey;
use App\Http\Middleware\EnsureAccountActive;
use App\Http\Middleware\EnsureRole;
use App\Http\Middleware\RequireMfa;
use App\Http\Middleware\RequireSudo;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();

        $middleware->prepend([
            AssignRequestId::class,
            SecurityHeaders::class,
        ]);

        $middleware->alias([
            'account.active' => EnsureAccountActive::class,
            'role' => EnsureRole::class,
            'mfa.required' => RequireMfa::class,
            'sudo' => RequireSudo::class,
            'idempotent' => EnforceIdempotencyKey::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(static fn (Request $request): bool => $request->is('api/*') || $request->expectsJson());

        $exceptions->render(function (DomainException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            $response = ApiResponse::error(
                $e->getMessage(),
                $e->errorCode,
                $e->status,
                extraMeta: $e->context,
                request: $request,
            );

            if (isset($e->context['retry_after']) && is_int($e->context['retry_after'])) {
                $response->headers->set('Retry-After', (string) $e->context['retry_after']);
            }

            return $response;
        });

        $exceptions->render(function (ValidationException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            /** @var array<string, list<string>> $errors */
            $errors = $e->errors();

            return ApiResponse::error(
                'Validation failed.',
                'VALIDATION_FAILED',
                422,
                $errors,
                request: $request,
            );
        });

        $exceptions->render(function (AuthenticationException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return ApiResponse::error(
                'Authentication is required.',
                'UNAUTHENTICATED',
                401,
                request: $request,
            );
        });

        $exceptions->render(function (AuthorizationException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return ApiResponse::error(
                'You do not have permission to perform this action.',
                'FORBIDDEN',
                403,
                request: $request,
            );
        });

        $exceptions->render(function (TokenMismatchException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return ApiResponse::error(
                'Session or CSRF token expired. Please refresh and try again.',
                'CSRF_MISMATCH',
                419,
                request: $request,
            );
        });

        $exceptions->render(function (ThrottleRequestsException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            $retryAfter = $e->getHeaders()['Retry-After'] ?? null;
            $response = ApiResponse::error(
                'Too many requests. Please slow down and try again.',
                'RATE_LIMITED',
                429,
                extraMeta: $retryAfter !== null ? ['retry_after' => (int) $retryAfter] : [],
                request: $request,
            );

            if ($retryAfter !== null) {
                $response->headers->set('Retry-After', (string) $retryAfter);
            }

            return $response;
        });

        $exceptions->render(function (NotFoundHttpException|ModelNotFoundException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return ApiResponse::error(
                'The requested resource was not found.',
                'NOT_FOUND',
                404,
                request: $request,
            );
        });

        $exceptions->render(function (Throwable $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            $status = $e instanceof HttpExceptionInterface ? $e->getStatusCode() : 500;
            $code = match ($status) {
                400 => 'BAD_REQUEST',
                403 => 'FORBIDDEN',
                404 => 'NOT_FOUND',
                405 => 'METHOD_NOT_ALLOWED',
                409 => 'CONFLICT',
                419 => 'CSRF_MISMATCH',
                429 => 'RATE_LIMITED',
                503 => 'SERVICE_UNAVAILABLE',
                default => 'SERVER_ERROR',
            };

            $message = ($status < 500 && $e->getMessage() !== '')
                ? $e->getMessage()
                : 'An unexpected server error occurred.';

            return ApiResponse::error($message, $code, $status, request: $request);
        });
    })->create();
