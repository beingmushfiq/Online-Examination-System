<?php

use App\Http\Controllers\Api\V1\AccountController;
use App\Http\Controllers\Api\V1\Admin\AdminCategoryController;
use App\Http\Controllers\Api\V1\Admin\AdminDashboardController;
use App\Http\Controllers\Api\V1\Admin\AdminExamController;
use App\Http\Controllers\Api\V1\Admin\AdminOperationsController;
use App\Http\Controllers\Api\V1\Admin\AdminQuestionController;
use App\Http\Controllers\Api\V1\Admin\AdminResultController;
use App\Http\Controllers\Api\V1\Admin\AdminUserController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\MfaController;
use App\Http\Controllers\Api\V1\Student\StudentAttemptController;
use App\Http\Controllers\Api\V1\Student\StudentDashboardController;
use App\Http\Controllers\Api\V1\Student\StudentExamController;
use App\Http\Controllers\Api\V1\Student\StudentNotificationController;
use App\Http\Controllers\Api\V1\Student\StudentResultController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    // Public health probes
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
        Route::post('/me/avatar', [AccountController::class, 'uploadAvatar']);
        Route::delete('/me/avatar', [AccountController::class, 'deleteAvatar']);
        Route::get('/users/{user}/avatar', [AccountController::class, 'showAvatar']);
        Route::put('/me/password', [AccountController::class, 'updatePassword']);
        Route::post('/me/confirm-access', [AccountController::class, 'confirmAccess'])->middleware('throttle:sudo');

        Route::get('/me/sessions', [AccountController::class, 'sessions']);
        Route::delete('/me/sessions/{sessionHandle}', [AccountController::class, 'revokeSession']);

        Route::get('/me/mfa', [MfaController::class, 'status']);
        Route::post('/me/mfa/enroll', [MfaController::class, 'enroll']);
        Route::post('/me/mfa/confirm', [MfaController::class, 'confirm']);
        Route::post('/me/mfa/recovery-codes', [MfaController::class, 'regenerateRecoveryCodes'])->middleware('sudo');
        Route::delete('/me/mfa', [MfaController::class, 'disable'])->middleware('sudo');

        // Student Portal API
        Route::prefix('student')->middleware(['role:student'])->group(function (): void {
            Route::get('/dashboard', [StudentDashboardController::class, 'index']);
            Route::get('/exams', [StudentExamController::class, 'index']);
            Route::get('/exams/{exam}', [StudentExamController::class, 'show']);
            Route::post('/exams/{exam}/attempts', [StudentAttemptController::class, 'start'])->middleware('idempotent');

            Route::get('/attempts/{attempt}', [StudentAttemptController::class, 'show']);
            Route::post('/attempts/{attempt}/lease', [StudentAttemptController::class, 'acquireLease']);
            Route::put('/attempts/{attempt}/lease', [StudentAttemptController::class, 'heartbeatLease']);
            Route::put('/attempts/{attempt}/answers/{attemptQuestion}', [StudentAttemptController::class, 'saveAnswer'])
                ->middleware('throttle:answer-save')
                ->withoutMiddleware('throttle:api');
            Route::post('/attempts/{attempt}/submit', [StudentAttemptController::class, 'submit'])->middleware('idempotent');

            Route::get('/results', [StudentResultController::class, 'index']);
            Route::get('/results/{result}', [StudentResultController::class, 'show']);

            Route::get('/notifications', [StudentNotificationController::class, 'index']);
            Route::post('/notifications/read-all', [StudentNotificationController::class, 'markAllRead']);
            Route::post('/notifications/{notificationId}/read', [StudentNotificationController::class, 'markRead']);
        });

        // Admin Studio API (requires admin role + mandatory MFA when enabled)
        Route::prefix('admin')->middleware(['role:admin', 'mfa.required'])->group(function (): void {
            Route::get('/dashboard', [AdminDashboardController::class, 'index']);
            Route::get('/audit-logs', [AdminDashboardController::class, 'auditLogs']);

            Route::get('/categories', [AdminCategoryController::class, 'index']);
            Route::post('/categories', [AdminCategoryController::class, 'store'])->middleware('idempotent');
            Route::put('/categories/{category}', [AdminCategoryController::class, 'update']);
            Route::delete('/categories/{category}', [AdminCategoryController::class, 'destroy']);

            Route::get('/questions', [AdminQuestionController::class, 'index']);
            Route::post('/questions', [AdminQuestionController::class, 'store'])->middleware('idempotent');
            Route::get('/questions/export', [AdminQuestionController::class, 'exportCsv']);
            Route::post('/questions/import', [AdminQuestionController::class, 'importCsv'])->middleware('idempotent');
            Route::get('/questions/{question}', [AdminQuestionController::class, 'show']);
            Route::put('/questions/{question}', [AdminQuestionController::class, 'update']);
            Route::delete('/questions/{question}', [AdminQuestionController::class, 'destroy']);
            Route::post('/questions/{question}/archive', [AdminQuestionController::class, 'archive']);
            Route::post('/questions/{question}/restore', [AdminQuestionController::class, 'restore']);

            Route::get('/exams', [AdminExamController::class, 'index']);
            Route::post('/exams', [AdminExamController::class, 'store'])->middleware('idempotent');
            Route::get('/exams/{exam}', [AdminExamController::class, 'show']);
            Route::put('/exams/{exam}', [AdminExamController::class, 'updateOperational']);
            Route::get('/exams/{exam}/draft', [AdminExamController::class, 'getDraft']);
            Route::put('/exams/{exam}/draft', [AdminExamController::class, 'updateDraft']);
            Route::post('/exams/{exam}/publish', [AdminExamController::class, 'publish'])->middleware('idempotent');
            Route::post('/exams/{exam}/close', [AdminExamController::class, 'close'])->middleware('idempotent');
            Route::post('/exams/{exam}/reopen', [AdminExamController::class, 'reopen'])->middleware('idempotent');
            Route::post('/exams/{exam}/archive', [AdminExamController::class, 'archive'])->middleware('idempotent');

            Route::get('/results', [AdminResultController::class, 'index']);
            Route::get('/results/export', [AdminResultController::class, 'exportCsv']);
            Route::get('/results/{result}', [AdminResultController::class, 'show']);
            Route::post('/results/{result}/release', [AdminResultController::class, 'release'])->middleware(['sudo', 'idempotent']);
            Route::post('/results/{result}/withhold', [AdminResultController::class, 'withhold'])->middleware(['sudo', 'idempotent']);
            Route::get('/attempts', [AdminResultController::class, 'attempts']);
            Route::post('/attempts/{attempt}/void', [AdminResultController::class, 'voidAttempt'])->middleware(['sudo', 'idempotent']);
            Route::get('/reports/exams/{exam}', [AdminResultController::class, 'examReport']);

            Route::get('/students', [AdminUserController::class, 'students']);
            Route::get('/students/{user}', [AdminUserController::class, 'showStudent']);
            Route::put('/students/{user}', [AdminUserController::class, 'updateStudent']);
            Route::post('/students/{user}/avatar', [AdminUserController::class, 'uploadStudentAvatar']);
            Route::delete('/students/{user}/avatar', [AdminUserController::class, 'deleteStudentAvatar']);
            Route::delete('/students/{user}/sessions', [AdminUserController::class, 'revokeStudentSessions'])->middleware('sudo');
            Route::post('/students/{user}/suspend', [AdminUserController::class, 'suspend'])->middleware('sudo');
            Route::post('/students/{user}/reactivate', [AdminUserController::class, 'reactivate'])->middleware('sudo');
            Route::post('/students/{user}/deactivate', [AdminUserController::class, 'deactivate'])->middleware('sudo');

            Route::get('/admins', [AdminUserController::class, 'admins']);
            Route::post('/admins', [AdminUserController::class, 'createAdmin'])->middleware(['sudo', 'idempotent']);

            Route::get('/ops', [AdminOperationsController::class, 'index']);
            Route::post('/ops/reconcile-overdue', [AdminOperationsController::class, 'reconcileOverdue'])->middleware(['sudo', 'idempotent']);
            Route::post('/ops/release-due-results', [AdminOperationsController::class, 'releaseDueResults'])->middleware(['sudo', 'idempotent']);
        });
    });
});
