<?php

namespace App\Domain\Audit;

use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

final class AuditLogger
{
    /**
     * Sensitive keys that must never be persisted to audit logs or security logs.
     *
     * @var list<string>
     */
    private const FORBIDDEN_KEYS = [
        'password',
        'password_confirmation',
        'current_password',
        'token',
        'secret',
        'mfa_secret',
        'recovery_code',
        'recovery_codes',
        'totp_code',
        'code',
        'correct_answer',
        'session_id',
        'csrf',
    ];

    /**
     * @param  array<string, mixed>  $metadata
     */
    public function record(
        AuditAction $action,
        AuditOutcome $outcome,
        ?User $actor = null,
        ?string $targetType = null,
        ?string $targetPublicId = null,
        ?string $reason = null,
        array $metadata = [],
        ?Request $request = null,
    ): AuditLog {
        $req = $request ?? request();
        $requestId = $req->attributes->get('request_id');
        $cleanMeta = $this->sanitizeMetadata($metadata);
        $ipPrefix = $this->anonymizeIp($req->ip());
        $ua = $req->userAgent();
        $uaHash = is_string($ua) && $ua !== '' ? hash('sha256', $ua) : null;

        $entry = AuditLog::create([
            'actor_id' => $actor?->id,
            'actor_role' => $actor?->role->value,
            'action' => $action->value,
            'target_type' => $targetType,
            'target_public_id' => $targetPublicId,
            'outcome' => $outcome,
            'reason' => $reason !== null ? mb_substr(trim($reason), 0, 500) : null,
            'request_id' => is_string($requestId) ? $requestId : null,
            'ip_prefix' => $ipPrefix,
            'user_agent_hash' => $uaHash,
            'metadata' => $cleanMeta === [] ? null : $cleanMeta,
        ]);

        Log::channel('security')->info($action->value, [
            'audit_id' => $entry->public_id,
            'actor_public_id' => $actor?->public_id,
            'actor_role' => $actor?->role->value,
            'target_type' => $targetType,
            'target_public_id' => $targetPublicId,
            'outcome' => $outcome->value,
            'request_id' => $entry->request_id,
            'ip_prefix' => $ipPrefix,
            'metadata' => $cleanMeta,
        ]);

        return $entry;
    }

    /**
     * @param  array<string, mixed>  $metadata
     * @return array<string, mixed>
     */
    public function sanitizeMetadata(array $metadata): array
    {
        $clean = [];
        foreach ($metadata as $key => $value) {
            $lower = strtolower((string) $key);
            if ($this->isForbiddenKey($lower)) {
                continue;
            }
            if (is_array($value)) {
                $clean[$key] = $this->sanitizeMetadata($value);
            } elseif (is_scalar($value) || $value === null) {
                $clean[$key] = $value;
            }
        }

        return $clean;
    }

    private function isForbiddenKey(string $key): bool
    {
        foreach (self::FORBIDDEN_KEYS as $forbidden) {
            if ($key === $forbidden || str_contains($key, $forbidden)) {
                return true;
            }
        }

        return false;
    }

    public function anonymizeIp(?string $ip): ?string
    {
        if ($ip === null || $ip === '') {
            return null;
        }

        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false) {
            $parts = explode('.', $ip);
            $parts[3] = '0';

            return implode('.', $parts).'/24';
        }

        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) !== false) {
            $packed = inet_pton($ip);
            if ($packed === false) {
                return null;
            }
            // Keep first 48 bits (6 bytes), zero remaining 10 bytes.
            $masked = substr($packed, 0, 6).str_repeat("\0", 10);
            $formatted = inet_ntop($masked);

            return $formatted !== false ? $formatted.'/48' : null;
        }

        return null;
    }
}
