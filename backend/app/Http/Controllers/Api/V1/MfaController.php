<?php

namespace App\Http\Controllers\Api\V1;

use App\Domain\Audit\AuditLogger;
use App\Domain\Auth\LoginService;
use App\Domain\Auth\MfaService;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Http\ApiResponse;
use App\Http\Requests\Auth\ConfirmMfaRequest;
use App\Http\Requests\Auth\MfaChallengeRequest;
use App\Http\Resources\UserProfileResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class MfaController
{
    public function __construct(
        private readonly MfaService $mfaService,
        private readonly LoginService $loginService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function status(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return ApiResponse::success([
            'enabled' => $user->hasMfaEnabled(),
            'required' => $user->requiresMfa(),
            'recovery_codes_remaining' => $this->mfaService->remainingRecoveryCodesCount($user),
            'confirmed_at' => $user->mfa_confirmed_at?->toIso8601ZuluString(),
        ], 'MFA status retrieved.', request: $request);
    }

    public function enroll(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if ($user->hasMfaEnabled()) {
            return ApiResponse::error(
                'Multi-factor authentication is already enabled on this account.',
                'INVALID_STATE_TRANSITION',
                409,
                request: $request,
            );
        }

        $payload = $this->mfaService->beginEnrollment($user);

        $this->auditLogger->record(
            AuditAction::AuthMfaEnrolled,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );

        return ApiResponse::success($payload, 'Scan the QR code and confirm with a 6-digit code.', request: $request);
    }

    public function confirm(ConfirmMfaRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var string $code */
        $code = $request->validated('code');

        $recoveryCodes = $this->mfaService->confirmEnrollment($user, $code);
        if ($recoveryCodes === null) {
            return ApiResponse::error(
                'Invalid verification code.',
                'VALIDATION_FAILED',
                422,
                ['code' => ['The provided authenticator code is invalid or expired.']],
                request: $request,
            );
        }

        $this->auditLogger->record(
            AuditAction::AuthMfaConfirmed,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );

        return ApiResponse::success([
            'recovery_codes' => $recoveryCodes,
            'user' => (new UserProfileResource($user->fresh()))->resolve($request),
        ], 'Multi-factor authentication enabled. Store your recovery codes safely.', request: $request);
    }

    public function challenge(MfaChallengeRequest $request): JsonResponse
    {
        $pendingUserId = $request->session()->get(LoginService::PENDING_MFA_USER_ID);
        $expiresAt = $request->session()->get(LoginService::PENDING_MFA_EXPIRES_AT);
        $remember = (bool) $request->session()->get(LoginService::PENDING_MFA_REMEMBER, false);

        if (! is_int($pendingUserId) || ! is_int($expiresAt) || $expiresAt < now('UTC')->timestamp) {
            $request->session()->forget([
                LoginService::PENDING_MFA_USER_ID,
                LoginService::PENDING_MFA_REMEMBER,
                LoginService::PENDING_MFA_EXPIRES_AT,
            ]);

            return ApiResponse::error(
                'Your verification challenge has expired. Please log in again.',
                'UNAUTHENTICATED',
                401,
                request: $request,
            );
        }

        /** @var User|null $user */
        $user = User::query()->find($pendingUserId);
        if ($user === null || ! $user->status->canAuthenticate() || ! $user->hasMfaEnabled()) {
            return ApiResponse::error('Authentication session is no longer valid.', 'UNAUTHENTICATED', 401, request: $request);
        }

        $code = $request->validated('code');
        $recoveryCode = $request->validated('recovery_code');

        $verified = false;
        $method = 'totp';
        if (is_string($code) && $code !== '') {
            $verified = $this->mfaService->verifyTotp($user, $code);
        } elseif (is_string($recoveryCode) && $recoveryCode !== '') {
            $method = 'recovery_code';
            $verified = $this->mfaService->verifyAndConsumeRecoveryCode($user, $recoveryCode);
        }

        if (! $verified) {
            $this->auditLogger->record(
                AuditAction::AuthMfaChallengeFailed,
                AuditOutcome::Failure,
                actor: $user,
                targetType: 'user',
                targetPublicId: $user->public_id,
                metadata: ['method' => $method],
                request: $request,
            );

            return ApiResponse::error(
                'The verification code is invalid.',
                'INVALID_MFA_CODE',
                401,
                request: $request,
            );
        }

        $this->loginService->completeLogin($request, $user, $remember);

        $this->auditLogger->record(
            AuditAction::AuthMfaChallengeSucceeded,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            metadata: ['method' => $method],
            request: $request,
        );

        return ApiResponse::success(
            ['user' => (new UserProfileResource($user->fresh()))->resolve($request)],
            'Multi-factor authentication verified.',
            request: $request,
        );
    }

    public function regenerateRecoveryCodes(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $user->hasMfaEnabled()) {
            return ApiResponse::error('MFA is not enabled on this account.', 'INVALID_STATE_TRANSITION', 409, request: $request);
        }

        $codes = $this->mfaService->regenerateRecoveryCodes($user);

        $this->auditLogger->record(
            AuditAction::AuthMfaRecoveryRegenerated,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );

        return ApiResponse::success(
            ['recovery_codes' => $codes],
            'New recovery codes generated. Previous codes are invalidated.',
            request: $request,
        );
    }

    public function disable(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if ($user->requiresMfa()) {
            return ApiResponse::error(
                'Multi-factor authentication cannot be disabled while required for administrator accounts.',
                'MFA_REQUIRED',
                403,
                request: $request,
            );
        }

        $this->mfaService->disable($user);

        $this->auditLogger->record(
            AuditAction::AuthMfaDisabled,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );

        return ApiResponse::success(
            ['user' => (new UserProfileResource($user->fresh()))->resolve($request)],
            'Multi-factor authentication disabled.',
            request: $request,
        );
    }
}
