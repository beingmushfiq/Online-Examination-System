<?php

namespace App\Domain\Auth;

use App\Domain\Audit\AuditLogger;
use App\Enums\AccountStatus;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Exceptions\DomainException;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;

final class LoginService
{
    public const PENDING_MFA_USER_ID = 'oes_pending_mfa_user_id';

    public const PENDING_MFA_REMEMBER = 'oes_pending_mfa_remember';

    public const PENDING_MFA_EXPIRES_AT = 'oes_pending_mfa_expires_at';

    // Dummy bcrypt hash to mitigate timing differences on unknown email addresses.
    private const DUMMY_HASH = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi';

    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Authenticate credentials with progressive Redis lockout and account status enforcement.
     *
     * @return array{status: 'authenticated'|'mfa_required', user: User}
     */
    public function attempt(Request $request, string $email, string $password, bool $remember = false): array
    {
        $normalizedEmail = mb_strtolower(trim($email));
        $lockKey = $this->lockoutKey($normalizedEmail, (string) $request->ip());
        $failCountKey = $this->failCountKey($normalizedEmail, (string) $request->ip());
        $lockoutEnabled = (bool) config('oes.login_lockout.enabled', true);

        if ($lockoutEnabled) {
            $lockedUntil = Cache::get($lockKey);
            if (is_numeric($lockedUntil) && (int) $lockedUntil > now('UTC')->timestamp) {
                $retryAfter = max(1, (int) $lockedUntil - now('UTC')->timestamp);
                $this->auditLogger->record(
                    AuditAction::AuthLoginLocked,
                    AuditOutcome::Denied,
                    metadata: ['retry_after' => $retryAfter],
                    request: $request,
                );

                throw new DomainException(
                    'Too many failed login attempts. Please wait before trying again.',
                    'RATE_LIMITED',
                    429,
                    ['retry_after' => $retryAfter],
                );
            }
        }

        /** @var User|null $user */
        $user = User::query()->where('email', $normalizedEmail)->first();
        if ($user === null) {
            Hash::check($password, self::DUMMY_HASH);
            $passwordValid = false;
        } else {
            $passwordValid = Hash::check($password, $user->password);
        }

        if (! $passwordValid || $user === null) {
            $this->recordFailure($request, $user, $failCountKey, $lockKey);

            throw new DomainException(
                'The provided credentials are incorrect.',
                'INVALID_CREDENTIALS',
                401,
            );
        }

        if (! $user->status->canAuthenticate()) {
            $this->auditLogger->record(
                AuditAction::AuthLoginBlockedStatus,
                AuditOutcome::Denied,
                actor: $user,
                targetType: 'user',
                targetPublicId: $user->public_id,
                metadata: ['account_status' => $user->status->value],
                request: $request,
            );

            $errorCode = match ($user->status) {
                AccountStatus::Suspended => 'ACCOUNT_SUSPENDED',
                AccountStatus::Deactivated => 'ACCOUNT_DEACTIVATED',
                default => 'ACCOUNT_INACTIVE',
            };

            $message = match ($user->status) {
                AccountStatus::Suspended => 'Your account has been suspended. Please contact an administrator.',
                AccountStatus::Deactivated => 'This account has been deactivated.',
                default => 'Your account is not active yet.',
            };

            throw new DomainException($message, $errorCode, 403);
        }

        // Credentials valid and account active: clear failure counters.
        Cache::forget($failCountKey);
        Cache::forget($lockKey);

        if ($user->hasMfaEnabled()) {
            $request->session()->regenerate();
            $request->session()->put(self::PENDING_MFA_USER_ID, $user->id);
            $request->session()->put(self::PENDING_MFA_REMEMBER, $remember);
            $request->session()->put(self::PENDING_MFA_EXPIRES_AT, now('UTC')->addMinutes(5)->timestamp);

            return ['status' => 'mfa_required', 'user' => $user];
        }

        $this->completeLogin($request, $user, $remember);

        return ['status' => 'authenticated', 'user' => $user];
    }

    public function completeLogin(Request $request, User $user, bool $remember = false): void
    {
        Auth::guard('web')->login($user, $remember);
        $request->session()->regenerate();
        $request->session()->forget([
            self::PENDING_MFA_USER_ID,
            self::PENDING_MFA_REMEMBER,
            self::PENDING_MFA_EXPIRES_AT,
        ]);

        $user->forceFill(['last_login_at' => now('UTC')])->save();

        $this->auditLogger->record(
            AuditAction::AuthLoginSucceeded,
            AuditOutcome::Success,
            actor: $user,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );
    }

    private function recordFailure(Request $request, ?User $user, string $failCountKey, string $lockKey): void
    {
        if (! (bool) config('oes.login_lockout.enabled', true)) {
            $this->auditLogger->record(
                AuditAction::AuthLoginFailed,
                AuditOutcome::Failure,
                actor: $user,
                metadata: ['lockout_disabled' => true],
                request: $request,
            );

            return;
        }

        $failures = (int) Cache::get($failCountKey, 0) + 1;
        Cache::put($failCountKey, $failures, 1800);

        /** @var array<int, int> $schedule */
        $schedule = config('oes.login_lockout.progressive_lockout_seconds', [
            5 => 60,
            8 => 300,
            11 => 900,
        ]);

        $lockSeconds = 0;
        foreach ($schedule as $threshold => $seconds) {
            if ($failures >= $threshold) {
                $lockSeconds = $seconds;
            }
        }

        if ($lockSeconds > 0) {
            Cache::put($lockKey, now('UTC')->addSeconds($lockSeconds)->timestamp, $lockSeconds);
        }

        $this->auditLogger->record(
            AuditAction::AuthLoginFailed,
            AuditOutcome::Failure,
            actor: $user,
            metadata: ['consecutive_failures' => $failures, 'locked_seconds' => $lockSeconds],
            request: $request,
        );
    }

    private function lockoutKey(string $email, string $ip): string
    {
        return 'oes:login:lock:'.hash('sha256', $email.'|'.$ip);
    }

    private function failCountKey(string $email, string $ip): string
    {
        return 'oes:login:fails:'.hash('sha256', $email.'|'.$ip);
    }
}
