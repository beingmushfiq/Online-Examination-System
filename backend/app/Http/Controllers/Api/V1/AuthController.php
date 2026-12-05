<?php

namespace App\Http\Controllers\Api\V1;

use App\Domain\Audit\AuditLogger;
use App\Domain\Auth\LoginService;
use App\Enums\AccountStatus;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\UserRole;
use App\Http\ApiResponse;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Resources\UserProfileResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

final class AuthController
{
    public function __construct(
        private readonly LoginService $loginService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function register(RegisterRequest $request): JsonResponse
    {
        /** @var array{name: string, email: string, password: string, student_id?: string|null, phone?: string|null, department?: string|null, batch?: string|null} $validated */
        $validated = $request->validated();

        $user = new User;
        $user->name = $validated['name'];
        $user->email = $validated['email'];
        $user->student_id = $validated['student_id'] ?? null;
        $user->phone = $validated['phone'] ?? null;
        $user->department = $validated['department'] ?? null;
        $user->batch = $validated['batch'] ?? null;
        $user->password = $validated['password'];
        // Public registration always creates an active student account (no self-selected roles).
        $user->role = UserRole::Student;
        $requiresVerification = (bool) config('oes.email_verification_required', false);
        $user->status = $requiresVerification
            ? AccountStatus::PendingVerification
            : AccountStatus::Active;
        if (! $requiresVerification) {
            $user->last_login_at = now('UTC');
        }
        $user->save();

        if (! $requiresVerification) {
            Auth::guard('web')->login($user);
            if ($request->hasSession()) {
                $request->session()->regenerate();
            }
        }

        $this->auditLogger->record(
            AuditAction::AuthRegistered,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );

        return ApiResponse::success(
            [
                'user' => $requiresVerification ? null : (new UserProfileResource($user))->resolve($request),
                'verification_required' => $requiresVerification,
            ],
            $requiresVerification
                ? 'Registration recorded. Please verify your email address before signing in.'
                : 'Registration completed successfully.',
            201,
            request: $request,
        );
    }

    public function login(LoginRequest $request): JsonResponse
    {
        /** @var array{email: string, password: string, remember?: bool} $validated */
        $validated = $request->validated();

        $result = $this->loginService->attempt(
            $request,
            $validated['email'],
            $validated['password'],
            (bool) ($validated['remember'] ?? false),
        );

        if ($result['status'] === 'mfa_required') {
            return ApiResponse::success(
                [
                    'mfa_required' => true,
                    'user' => null,
                ],
                'Multi-factor authentication verification required.',
                200,
                request: $request,
            );
        }

        return ApiResponse::success(
            [
                'mfa_required' => false,
                'user' => (new UserProfileResource($result['user']))->resolve($request),
            ],
            'Authenticated successfully.',
            200,
            request: $request,
        );
    }

    public function logout(Request $request): JsonResponse
    {
        /** @var User|null $user */
        $user = $request->user();

        Auth::guard('web')->logout();
        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        if ($user !== null) {
            $this->auditLogger->record(
                AuditAction::AuthLogout,
                AuditOutcome::Success,
                actor: $user,
                targetType: 'user',
                targetPublicId: $user->public_id,
                request: $request,
            );
        }

        return ApiResponse::success(null, 'Logged out successfully.', request: $request);
    }

    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        /** @var array{email: string} $validated */
        $validated = $request->validated();

        Password::sendResetLink(['email' => $validated['email']]);

        $this->auditLogger->record(
            AuditAction::AuthPasswordResetRequested,
            AuditOutcome::Success,
            request: $request,
        );

        // Always return an identical message to prevent user enumeration.
        return ApiResponse::success(
            null,
            'If an account exists for that email address, a password reset link has been sent.',
            request: $request,
        );
    }

    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        /** @var array{token: string, email: string, password: string} $validated */
        $validated = $request->validated();

        $status = Password::reset(
            [
                'email' => $validated['email'],
                'password' => $validated['password'],
                'password_confirmation' => $request->input('password_confirmation'),
                'token' => $validated['token'],
            ],
            function (User $user, string $password) use ($request): void {
                $user->forceFill([
                    'password' => $password,
                    'remember_token' => Str::random(60),
                ])->save();

                // Revoke all existing DB sessions after password recovery.
                DB::table((string) config('session.table', 'sessions'))
                    ->where('user_id', $user->id)
                    ->delete();

                $this->auditLogger->record(
                    AuditAction::AuthPasswordResetCompleted,
                    AuditOutcome::Success,
                    actor: $user,
                    targetType: 'user',
                    targetPublicId: $user->public_id,
                    request: $request,
                );
            }
        );

        if ($status !== Password::PASSWORD_RESET) {
            return ApiResponse::error(
                'The password reset link is invalid or has expired.',
                'VALIDATION_FAILED',
                422,
                ['token' => ['The password reset link is invalid or has expired.']],
                request: $request,
            );
        }

        return ApiResponse::success(null, 'Password has been reset. Please log in again.', request: $request);
    }
}
