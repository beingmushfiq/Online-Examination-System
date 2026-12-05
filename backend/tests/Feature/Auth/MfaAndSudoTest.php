<?php

use App\Models\User;
use PragmaRX\Google2FA\Google2FA;

test('admin can enroll TOTP MFA, confirm with valid code, and receive 10 recovery codes', function (): void {
    $admin = User::factory()->admin()->create(['password' => 'AdminPass123']);

    $this->actingAs($admin, 'web');

    $enroll = $this->withHeaders(spaHeaders())->postJson('/api/v1/me/mfa/enroll')
        ->assertOk()
        ->assertJsonStructure(['data' => ['secret', 'otpauth_uri', 'qr_svg']]);

    $secret = (string) $enroll->json('data.secret');
    expect((string) $enroll->json('data.qr_svg'))->toContain('<svg');

    $validCode = (new Google2FA)->getCurrentOtp($secret);

    $confirm = $this->withHeaders(spaHeaders())->postJson('/api/v1/me/mfa/confirm', [
        'code' => $validCode,
    ])->assertOk()
        ->assertJsonPath('data.user.mfa_enabled', true);

    expect($confirm->json('data.recovery_codes'))->toHaveCount(10);
});

test('MFA login challenge verifies TOTP, blocks replay, and consumes single-use recovery code', function (): void {
    $secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
    $admin = User::factory()->admin()->withMfa($secret)->create([
        'email' => 'mfa-admin@example.com',
        'password' => 'AdminPass123',
    ]);

    $login = $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => 'mfa-admin@example.com',
        'password' => 'AdminPass123',
    ])->assertOk()
        ->assertJsonPath('data.mfa_required', true)
        ->assertJsonPath('data.user', null);

    $otp = (new Google2FA)->getCurrentOtp($secret);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/mfa/challenge', [
        'code' => $otp,
    ])->assertOk()
        ->assertJsonPath('data.user.id', $admin->public_id);

    // Log out and verify the same TOTP cannot be replayed immediately
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/logout')->assertOk();
    $this->app['auth']->forgetGuards();

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => 'mfa-admin@example.com',
        'password' => 'AdminPass123',
    ])->assertOk()->assertJsonPath('data.mfa_required', true);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/mfa/challenge', [
        'code' => $otp,
    ])->assertStatus(401)->assertJsonPath('code', 'INVALID_MFA_CODE');

    // Use a single-use recovery code to succeed
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/mfa/challenge', [
        'recovery_code' => 'ABCDE-12345',
    ])->assertOk()->assertJsonPath('data.user.mfa_recovery_codes_remaining', 1);

    // Reusing the same recovery code must fail
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/logout')->assertOk();
    $this->app['auth']->forgetGuards();

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => 'mfa-admin@example.com',
        'password' => 'AdminPass123',
    ])->assertOk();

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/mfa/challenge', [
        'recovery_code' => 'ABCDE-12345',
    ])->assertStatus(401);
});

test('mandatory admin MFA blocks admin endpoints until enrolled', function (): void {
    config()->set('oes.admin_mfa_required', true);
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin, 'web');

    $this->withHeaders(spaHeaders())->getJson('/api/v1/admin/dashboard')
        ->assertStatus(403)
        ->assertJsonPath('code', 'MFA_ENROLLMENT_REQUIRED');
});

test('sudo mode grants elevated access for 15 minutes and expires cleanly', function (): void {
    $admin = User::factory()->admin()->create(['password' => 'AdminPass123']);

    $this->actingAs($admin, 'web');

    $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/ops/reconcile-overdue')
        ->assertStatus(403)
        ->assertJsonPath('code', 'SUDO_REQUIRED');

    $this->withHeaders(spaHeaders())->postJson('/api/v1/me/confirm-access', [
        'password' => 'AdminPass123',
    ])->assertOk()->assertJsonPath('data.sudo_active', true);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/ops/reconcile-overdue')
        ->assertOk()
        ->assertJsonPath('data.reconciled_count', 0);

    $this->travel(16)->minutes();

    $this->withHeaders(spaHeaders())->postJson('/api/v1/admin/ops/reconcile-overdue')
        ->assertStatus(403)
        ->assertJsonPath('code', 'SUDO_REQUIRED');
});
