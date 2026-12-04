<?php

namespace App\Domain\Auth;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;

final class SudoModeService
{
    public const SESSION_KEY = 'oes_sudo_confirmed_at';

    public function __construct(
        private readonly MfaService $mfaService,
    ) {}

    public function confirm(Request $request, User $user, string $password, ?string $totpCode = null): bool
    {
        if (! Hash::check($password, $user->password)) {
            return false;
        }

        if ($user->hasMfaEnabled()) {
            if ($totpCode === null || ! $this->mfaService->verifyTotp($user, $totpCode)) {
                return false;
            }
        }

        $request->session()->put(self::SESSION_KEY, now('UTC')->timestamp);

        return true;
    }

    public function isActive(Request $request): bool
    {
        return $this->expiresAt($request) !== null;
    }

    public function expiresAt(Request $request): ?Carbon
    {
        if (! $request->hasSession()) {
            return null;
        }

        $confirmedTs = $request->session()->get(self::SESSION_KEY);
        if (! is_int($confirmedTs)) {
            return null;
        }

        $ttlMinutes = (int) config('oes.sudo_ttl_minutes', 15);
        $expiresAt = Carbon::createFromTimestampUTC($confirmedTs)->addMinutes($ttlMinutes);

        if ($expiresAt->isPast()) {
            $request->session()->forget(self::SESSION_KEY);

            return null;
        }

        return $expiresAt;
    }

    public function clear(Request $request): void
    {
        if ($request->hasSession()) {
            $request->session()->forget(self::SESSION_KEY);
        }
    }
}
