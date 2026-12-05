<?php

use App\Enums\AuditAction;
use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Support\Str;

test('health live and ready endpoints return minimal safe responses', function (): void {
    $this->getJson('/api/v1/health/live')
        ->assertOk()
        ->assertJsonPath('data.status', 'ok')
        ->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
        ->assertHeader('X-Frame-Options', 'DENY')
        ->assertHeader('Content-Security-Policy');

    $this->getJson('/api/v1/health/ready')
        ->assertOk()
        ->assertJsonPath('data.status', 'ready');
});

test('request id header echoes valid UUIDs and replaces invalid ones', function (): void {
    $validUuid = (string) Str::uuid();

    $res1 = $this->withHeader('X-Request-Id', $validUuid)->getJson('/api/v1/health/live');
    $res1->assertOk()
        ->assertHeader('X-Request-Id', $validUuid)
        ->assertJsonPath('meta.request_id', $validUuid);

    $res2 = $this->withHeader('X-Request-Id', 'malicious<script>')->getJson('/api/v1/health/live');
    $res2->assertOk();
    expect(Str::isUuid((string) $res2->headers->get('X-Request-Id')))->toBeTrue();
});

test('role boundaries deny guests and students from admin routes and audit denials', function (): void {
    $student = User::factory()->create();

    $this->getJson('/api/v1/me')->assertStatus(401);
    $this->getJson('/api/v1/admin/dashboard')->assertStatus(401);

    $this->actingAs($student, 'web');
    $this->withHeaders(spaHeaders())->getJson('/api/v1/admin/dashboard')
        ->assertStatus(403)
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(AuditLog::query()->where('action', AuditAction::AuthorizationDenied->value)->count())->toBe(1);
});

test('role boundaries allow admins on admin routes and deny student-only routes', function (): void {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin, 'web');
    $this->withHeaders(spaHeaders())->getJson('/api/v1/admin/dashboard')->assertOk();
    $this->withHeaders(spaHeaders())->getJson('/api/v1/student/dashboard')->assertStatus(403);
});

test('audit logs are strictly append-only', function (): void {
    $entry = AuditLog::create([
        'action' => AuditAction::AuthLoginSucceeded->value,
        'outcome' => 'success',
    ]);

    expect(fn () => $entry->update(['reason' => 'tampered']))->toThrow(LogicException::class)
        ->and(fn () => $entry->delete())->toThrow(LogicException::class);
});

test('oes:admin:create CLI command provisions admin securely and enforces password policy', function (): void {
    $this->artisan('oes:admin:create', [
        '--name' => 'CLI Admin',
        '--email' => 'cli-admin@example.com',
        '--password' => 'weak',
    ])->assertFailed();

    $this->artisan('oes:admin:create', [
        '--name' => 'CLI Admin',
        '--email' => 'cli-admin@example.com',
        '--password' => 'StrongAdminPass123',
    ])->assertSuccessful();

    $admin = User::query()->where('email', 'cli-admin@example.com')->firstOrFail();
    expect($admin->role)->toBe(UserRole::Admin)
        ->and(AuditLog::query()->where('action', AuditAction::AccountAdminProvisioned->value)->count())->toBe(1);
});
