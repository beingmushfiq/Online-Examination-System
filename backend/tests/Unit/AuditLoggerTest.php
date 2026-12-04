<?php

use App\Domain\Audit\AuditLogger;

test('audit logger redacts sensitive keys recursively', function (): void {
    $logger = new AuditLogger;

    $sanitized = $logger->sanitizeMetadata([
        'action_source' => 'web',
        'password' => 'SuperSecret123',
        'mfa_secret' => 'JBSWY3DPEHPK3PXP',
        'correct_answer' => 'A',
        'nested' => [
            'safe' => 'kept',
            'csrf_token' => 'strip-me',
            'recovery_codes' => ['AAA-BBB'],
        ],
    ]);

    expect($sanitized)->toBe([
        'action_source' => 'web',
        'nested' => [
            'safe' => 'kept',
        ],
    ]);
});

test('audit logger anonymizes ipv4 and ipv6 addresses', function (): void {
    $logger = new AuditLogger;

    expect($logger->anonymizeIp('203.0.113.42'))->toBe('203.0.113.0/24')
        ->and($logger->anonymizeIp('2001:db8:85a3:0:0:8a2e:370:7334'))->toBe('2001:db8:85a3::/48')
        ->and($logger->anonymizeIp('invalid-ip'))->toBeNull()
        ->and($logger->anonymizeIp(null))->toBeNull();
});
