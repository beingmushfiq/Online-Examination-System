<?php

namespace App\Domain\Auth;

use App\Models\User;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use PragmaRX\Google2FA\Google2FA;

final class MfaService
{
    private const RECOVERY_CODE_COUNT = 10;

    public function __construct(
        private readonly Google2FA $google2fa = new Google2FA,
    ) {}

    /**
     * Begin enrollment: generates a new unconfirmed TOTP secret and inline SVG QR code.
     *
     * @return array{secret: string, otpauth_uri: string, qr_svg: string}
     */
    public function beginEnrollment(User $user): array
    {
        $secret = $this->google2fa->generateSecretKey(32);
        $issuer = (string) config('oes.mfa_issuer', 'Online Examination System');
        $otpauthUri = $this->google2fa->getQRCodeUrl($issuer, $user->email, $secret);

        $user->forceFill([
            'mfa_secret' => $secret,
            'mfa_confirmed_at' => null,
            'mfa_recovery_codes' => null,
        ])->save();

        return [
            'secret' => $secret,
            'otpauth_uri' => $otpauthUri,
            'qr_svg' => $this->renderQrSvg($otpauthUri),
        ];
    }

    /**
     * Confirm enrollment with a valid TOTP code and issue 10 single-use recovery codes.
     *
     * @return list<string>|null Plaintext recovery codes (shown once), or null if code invalid
     */
    public function confirmEnrollment(User $user, string $code): ?array
    {
        if ($user->mfa_secret === null) {
            return null;
        }

        if (! $this->verifyTotp($user, $code, allowUnconfirmed: true)) {
            return null;
        }

        $plainCodes = $this->generateRecoveryCodes();
        $hashedCodes = array_map(static fn (string $c): string => Hash::make($c), $plainCodes);

        $user->forceFill([
            'mfa_confirmed_at' => now('UTC'),
            'mfa_recovery_codes' => $hashedCodes,
        ])->save();

        return $plainCodes;
    }

    /**
     * Verify a 6-digit TOTP code with replay prevention across the active 30s window.
     */
    public function verifyTotp(User $user, string $code, bool $allowUnconfirmed = false): bool
    {
        if ($user->mfa_secret === null) {
            return false;
        }

        if (! $allowUnconfirmed && $user->mfa_confirmed_at === null) {
            return false;
        }

        $normalized = preg_replace('/\s+/', '', trim($code)) ?? '';
        if (! preg_match('/^\d{6}$/', $normalized)) {
            return false;
        }

        $replayKey = sprintf('oes:mfa:used:%d:%s', $user->id, hash('sha256', $normalized));
        if (Cache::has($replayKey)) {
            return false;
        }

        $timestamp = $this->google2fa->verifyKeyNewer($user->mfa_secret, $normalized, null, 1);
        if ($timestamp === false) {
            return false;
        }

        // Prevent replay of the same 6-digit code for 90 seconds (3 TOTP windows).
        Cache::put($replayKey, 1, 90);

        return true;
    }

    /**
     * Verify and consume a single-use recovery code.
     */
    public function verifyAndConsumeRecoveryCode(User $user, string $recoveryCode): bool
    {
        $codes = $user->mfa_recovery_codes;
        if (! is_array($codes) || $codes === []) {
            return false;
        }

        $normalized = strtoupper(trim($recoveryCode));
        foreach ($codes as $index => $hash) {
            if (is_string($hash) && Hash::check($normalized, $hash)) {
                unset($codes[$index]);
                $user->forceFill([
                    'mfa_recovery_codes' => array_values($codes),
                ])->save();

                return true;
            }
        }

        return false;
    }

    /**
     * Regenerate 10 fresh single-use recovery codes for an MFA-enabled user.
     *
     * @return list<string>
     */
    public function regenerateRecoveryCodes(User $user): array
    {
        $plainCodes = $this->generateRecoveryCodes();
        $hashedCodes = array_map(static fn (string $c): string => Hash::make($c), $plainCodes);

        $user->forceFill([
            'mfa_recovery_codes' => $hashedCodes,
        ])->save();

        return $plainCodes;
    }

    public function disable(User $user): void
    {
        $user->forceFill([
            'mfa_secret' => null,
            'mfa_confirmed_at' => null,
            'mfa_recovery_codes' => null,
        ])->save();
    }

    public function remainingRecoveryCodesCount(User $user): int
    {
        return is_array($user->mfa_recovery_codes) ? count($user->mfa_recovery_codes) : 0;
    }

    /**
     * @return list<string>
     */
    private function generateRecoveryCodes(): array
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $max = strlen($alphabet) - 1;
        $codes = [];

        for ($i = 0; $i < self::RECOVERY_CODE_COUNT; $i++) {
            $part1 = '';
            $part2 = '';
            for ($j = 0; $j < 5; $j++) {
                $part1 .= $alphabet[random_int(0, $max)];
                $part2 .= $alphabet[random_int(0, $max)];
            }
            $codes[] = $part1.'-'.$part2;
        }

        return $codes;
    }

    private function renderQrSvg(string $otpauthUri): string
    {
        $renderer = new ImageRenderer(
            new RendererStyle(220, 2),
            new SvgImageBackEnd
        );

        return (new Writer($renderer))->writeString($otpauthUri);
    }
}
