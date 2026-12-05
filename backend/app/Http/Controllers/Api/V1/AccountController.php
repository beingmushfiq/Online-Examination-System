<?php

namespace App\Http\Controllers\Api\V1;

use App\Domain\Accounts\UserAvatarService;
use App\Domain\Audit\AuditLogger;
use App\Domain\Auth\SudoModeService;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Http\ApiResponse;
use App\Http\Requests\Account\ConfirmAccessRequest;
use App\Http\Requests\Account\UpdatePasswordRequest;
use App\Http\Requests\Account\UpdateProfileRequest;
use App\Http\Requests\Account\UploadAvatarRequest;
use App\Http\Resources\UserProfileResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use stdClass;
use Symfony\Component\HttpFoundation\Response;

final class AccountController
{
    public function __construct(
        private readonly SudoModeService $sudoModeService,
        private readonly AuditLogger $auditLogger,
        private readonly UserAvatarService $avatarService,
    ) {}

    public function me(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return ApiResponse::success(
            ['user' => (new UserProfileResource($user))->resolve($request)],
            'Authenticated user retrieved.',
            request: $request,
        );
    }

    public function updateProfile(UpdateProfileRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var array{name: string, phone?: string|null, department?: string|null, batch?: string|null} $validated */
        $validated = $request->validated();

        $user->update([
            'name' => $validated['name'],
            'phone' => $validated['phone'] ?? null,
            'department' => $validated['department'] ?? null,
            'batch' => $user->isStudent() ? ($validated['batch'] ?? null) : null,
        ]);

        $this->auditLogger->record(
            AuditAction::AccountProfileUpdated,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );

        return ApiResponse::success(
            ['user' => (new UserProfileResource($user->fresh()))->resolve($request)],
            'Profile updated.',
            request: $request,
        );
    }

    public function uploadAvatar(UploadAvatarRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $file = $request->file('avatar');
        if (! $file instanceof UploadedFile) {
            return ApiResponse::error('No image file uploaded.', 'VALIDATION_ERROR', 422, request: $request);
        }

        $updated = $this->avatarService->store($user, $file);

        $this->auditLogger->record(
            AuditAction::AccountAvatarUpdated,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );

        return ApiResponse::success(
            ['user' => (new UserProfileResource($updated))->resolve($request)],
            'Profile photo updated.',
            request: $request,
        );
    }

    public function deleteAvatar(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $updated = $this->avatarService->delete($user);

        $this->auditLogger->record(
            AuditAction::AccountAvatarRemoved,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );

        return ApiResponse::success(
            ['user' => (new UserProfileResource($updated))->resolve($request)],
            'Profile photo removed.',
            request: $request,
        );
    }

    public function showAvatar(Request $request, User $user): Response
    {
        /** @var User $actor */
        $actor = $request->user();
        if ($actor->id !== $user->id && ! $actor->isAdmin()) {
            return ApiResponse::error(
                'You are not authorized to view this profile photo.',
                'FORBIDDEN',
                403,
                request: $request,
            );
        }

        return $this->avatarService->serve($user);
    }

    public function updatePassword(UpdatePasswordRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var string $password */
        $password = $request->validated('password');

        $user->forceFill(['password' => $password])->save();

        // Revoke all other active sessions on password change.
        $currentSessionId = $request->session()->getId();
        DB::table((string) config('session.table', 'sessions'))
            ->where('user_id', $user->id)
            ->where('id', '!=', $currentSessionId)
            ->delete();

        $this->auditLogger->record(
            AuditAction::AuthPasswordChanged,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );

        return ApiResponse::success(null, 'Password updated and other sessions revoked.', request: $request);
    }

    public function confirmAccess(ConfirmAccessRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var string $password */
        $password = $request->validated('password');
        $totp = $request->validated('totp_code');

        $confirmed = $this->sudoModeService->confirm(
            $request,
            $user,
            $password,
            is_string($totp) ? $totp : null,
        );

        if (! $confirmed) {
            $this->auditLogger->record(
                AuditAction::AuthSudoFailed,
                AuditOutcome::Failure,
                actor: $user,
                targetType: 'user',
                targetPublicId: $user->public_id,
                request: $request,
            );

            return ApiResponse::error(
                'Unable to confirm credentials.',
                'VALIDATION_FAILED',
                422,
                ['password' => ['Invalid password or authenticator code.']],
                request: $request,
            );
        }

        $this->auditLogger->record(
            AuditAction::AuthSudoConfirmed,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );

        return ApiResponse::success([
            'sudo_active' => true,
            'sudo_expires_at' => $this->sudoModeService->expiresAt($request)?->toIso8601ZuluString(),
        ], 'Elevated access confirmed.', request: $request);
    }

    public function sessions(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $currentId = $request->session()->getId();

        $rows = DB::table((string) config('session.table', 'sessions'))
            ->where('user_id', $user->id)
            ->orderByDesc('last_activity')
            ->get();

        $sessions = $rows->map(function (stdClass $row) use ($currentId): array {
            $sessionId = (string) $row->id;

            return [
                // Never expose raw session IDs in JSON; use SHA-256 handle for revocation.
                'id' => hash('sha256', $sessionId),
                'is_current' => hash_equals($currentId, $sessionId),
                'ip_prefix' => $this->auditLogger->anonymizeIp(is_string($row->ip_address) ? $row->ip_address : null),
                'user_agent' => is_string($row->user_agent) ? mb_substr($row->user_agent, 0, 160) : null,
                'last_active_at' => Carbon::createFromTimestampUTC((int) $row->last_activity)->toIso8601ZuluString(),
            ];
        })->values();

        return ApiResponse::success(['sessions' => $sessions], 'Active sessions retrieved.', request: $request);
    }

    public function revokeSession(Request $request, string $sessionHandle): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $currentId = $request->session()->getId();

        $rows = DB::table((string) config('session.table', 'sessions'))
            ->where('user_id', $user->id)
            ->get(['id']);

        $matchedId = null;
        foreach ($rows as $row) {
            if (hash_equals(hash('sha256', (string) $row->id), $sessionHandle)) {
                $matchedId = (string) $row->id;
                break;
            }
        }

        if ($matchedId === null) {
            return ApiResponse::error('Session not found.', 'NOT_FOUND', 404, request: $request);
        }

        if (hash_equals($currentId, $matchedId)) {
            return ApiResponse::error(
                'Use logout to end your current session.',
                'INVALID_STATE_TRANSITION',
                409,
                request: $request,
            );
        }

        DB::table((string) config('session.table', 'sessions'))
            ->where('id', $matchedId)
            ->where('user_id', $user->id)
            ->delete();

        $this->auditLogger->record(
            AuditAction::AuthSessionRevoked,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );

        return ApiResponse::success(null, 'Session revoked.', request: $request);
    }
}
