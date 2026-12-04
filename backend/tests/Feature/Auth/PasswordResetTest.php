<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;

test('forgot password returns identical generic 200 regardless of email existence', function (): void {
    Notification::fake();
    User::factory()->create(['email' => 'known@example.com']);

    $known = $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/forgot-password', [
        'email' => 'known@example.com',
    ])->assertOk();

    $unknown = $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/forgot-password', [
        'email' => 'unknown@example.com',
    ])->assertOk();

    expect($known->json('message'))->toBe($unknown->json('message'));
});

test('password reset updates password and revokes all existing sessions', function (): void {
    $user = User::factory()->create(['email' => 'reset@example.com', 'password' => 'OldPass1234']);

    DB::table('sessions')->insert([
        'id' => 'stale-session-1',
        'user_id' => $user->id,
        'ip_address' => '127.0.0.1',
        'user_agent' => 'TestBrowser',
        'payload' => base64_encode(serialize([])),
        'last_activity' => now('UTC')->timestamp,
    ]);

    $token = Password::createToken($user);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/reset-password', [
        'token' => $token,
        'email' => 'reset@example.com',
        'password' => 'NewStrongPass99',
        'password_confirmation' => 'NewStrongPass99',
    ])->assertOk()->assertJsonPath('success', true);

    expect(Hash::check('NewStrongPass99', $user->fresh()->password))->toBeTrue()
        ->and(DB::table('sessions')->where('user_id', $user->id)->count())->toBe(0);
});

test('password reset rejects invalid token', function (): void {
    User::factory()->create(['email' => 'badtoken@example.com']);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/reset-password', [
        'token' => 'not-a-valid-token',
        'email' => 'badtoken@example.com',
        'password' => 'NewStrongPass99',
        'password_confirmation' => 'NewStrongPass99',
    ])->assertStatus(422)->assertJsonPath('code', 'VALIDATION_FAILED');
});
