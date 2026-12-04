<?php

use App\Http\ApiResponse;
use App\Http\Controllers\Api\V1\AccountController;
use App\Http\Controllers\Api\V1\AdminProbeController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\MfaController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    // Public health probes (minimal non-sensitive responses)
    Route::get('/health/live', [HealthController::class, 'live']);
    Route::get('/health/ready', [HealthController::class, 'ready']);

    // Public authentication endpoints
    Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:register');
    Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
    Route::post('/auth/mfa/challenge', [MfaController::class, 'challenge'])->middleware('throttle:mfa-challenge');
    Route::post('/auth/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:password-reset');
    Route::post('/auth/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:password-reset');

    // Authenticated user endpoints
    Route::middleware(['auth:sanctum', 'account.active', 'throttle:api'])->group(function (): void {
        Route::post('/auth/logout', [AuthController::class, 'logout']);

        Route::get('/me', [AccountController::class, 'me']);
        Route::put('/me/profile', [AccountController::class, 'updateProfile']);
        Route::put('/me/password', [AccountController::class, 'updatePassword']);
        Route::post('/me/confirm-access', [AccountController::class, 'confirmAccess'])->middleware('throttle:sudo');

        Route::get('/me/sessions', [AccountController::class, 'sessions']);
        Route::delete('/me/sessions/{sessionHandle}', [AccountController::class, 'revokeSession']);

        Route::get('/me/mfa', [MfaController::class, 'status']);
        Route::post('/me/mfa/enroll', [MfaController::class, 'enroll']);
        Route::post('/me/mfa/confirm', [MfaController::class, 'confirm']);
        Route::post('/me/mfa/recovery-codes', [MfaController::class, 'regenerateRecoveryCodes'])->middleware('sudo');
        Route::delete('/me/mfa', [MfaController::class, 'disable'])->middleware('sudo');

        // Student Portal namespace (Phase 2 expands full routes)
        Route::prefix('student')->middleware(['role:student'])->group(function (): void {
            Route::get('/ping', static fn (Request $request) => ApiResponse::success(
                ['workspace' => 'student_portal', 'phase' => 1],
                'Student access verified.',
                request: $request,
            ));
        });

        // Admin Studio namespace (requires admin role + mandatory MFA when enabled)
        Route::prefix('admin')->middleware(['role:admin', 'mfa.required'])->group(function (): void {
            Route::get('/status', [AdminProbeController::class, 'status']);
            Route::post('/sudo-check', [AdminProbeController::class, 'sudoCheck'])->middleware('sudo');
        });
    });
});
