<?php

namespace App\Http\Resources;

use App\Domain\Auth\MfaService;
use App\Domain\Auth\SudoModeService;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin User
 */
final class UserProfileResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var User $user */
        $user = $this->resource;
        $sudoExpires = app(SudoModeService::class)->expiresAt($request);
        $mfaEnabled = $user->hasMfaEnabled();
        $mfaRequired = $user->requiresMfa();

        return [
            'id' => $user->public_id,
            'student_id' => $user->student_id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'department' => $user->department,
            'batch' => $user->batch,
            'avatar_url' => $user->avatarUrl(),
            'role' => $user->role->value,
            'status' => $user->status->value,
            'mfa_enabled' => $mfaEnabled,
            'mfa_required' => $mfaRequired,
            'mfa_enrollment_required' => $mfaRequired && ! $mfaEnabled,
            'mfa_recovery_codes_remaining' => $mfaEnabled
                ? app(MfaService::class)->remainingRecoveryCodesCount($user)
                : 0,
            'sudo_active' => $sudoExpires !== null,
            'sudo_expires_at' => $sudoExpires?->toIso8601ZuluString(),
            'display_timezone' => (string) config('oes.display_timezone', 'Asia/Dhaka'),
            'last_login_at' => $user->last_login_at?->toIso8601ZuluString(),
            'created_at' => $user->created_at->toIso8601ZuluString(),
        ];
    }
}
