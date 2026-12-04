<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

test('authenticated user updates profile and password and revokes other sessions', function (): void {
    $user = User::factory()->create(['name' => 'Original Name', 'password' => 'OldPass1234']);

    $this->actingAs($user, 'web');

    $this->withHeaders(spaHeaders())->putJson('/api/v1/me/profile', [
        'name' => 'Updated Name',
    ])->assertOk()->assertJsonPath('data.user.name', 'Updated Name');

    DB::table('sessions')->insert([
        'id' => 'other-device-session',
        'user_id' => $user->id,
        'ip_address' => '198.51.100.22',
        'user_agent' => 'OtherBrowser/1.0',
        'payload' => base64_encode(serialize([])),
        'last_activity' => now('UTC')->timestamp,
    ]);

    $this->withHeaders(spaHeaders())->putJson('/api/v1/me/password', [
        'current_password' => 'OldPass1234',
        'password' => 'BrandNewPass99',
        'password_confirmation' => 'BrandNewPass99',
    ])->assertOk();

    expect(Hash::check('BrandNewPass99', $user->fresh()->password))->toBeTrue()
        ->and(DB::table('sessions')->where('id', 'other-device-session')->exists())->toBeFalse();
});

test('sessions endpoint masks session ids and blocks cross-user revocation', function (): void {
    $alice = User::factory()->create();
    $bob = User::factory()->create();

    DB::table('sessions')->insert([
        [
            'id' => 'alice-second-session',
            'user_id' => $alice->id,
            'ip_address' => '198.51.100.14',
            'user_agent' => 'AliceMobile',
            'payload' => base64_encode(serialize([])),
            'last_activity' => now('UTC')->timestamp,
        ],
        [
            'id' => 'bob-session',
            'user_id' => $bob->id,
            'ip_address' => '198.51.100.99',
            'user_agent' => 'BobLaptop',
            'payload' => base64_encode(serialize([])),
            'last_activity' => now('UTC')->timestamp,
        ],
    ]);

    $this->actingAs($alice, 'web');

    $list = $this->withHeaders(spaHeaders())->getJson('/api/v1/me/sessions')
        ->assertOk();

    $rawJson = $list->getContent() ?: '';
    expect($rawJson)->not->toContain('alice-second-session')
        ->and($rawJson)->not->toContain('bob-session');

    $aliceHandle = hash('sha256', 'alice-second-session');
    $bobHandle = hash('sha256', 'bob-session');

    // Alice cannot revoke Bob's session
    $this->withHeaders(spaHeaders())->deleteJson("/api/v1/me/sessions/{$bobHandle}")
        ->assertStatus(404);

    // Alice can revoke her own other session
    $this->withHeaders(spaHeaders())->deleteJson("/api/v1/me/sessions/{$aliceHandle}")
        ->assertOk();

    expect(DB::table('sessions')->where('id', 'alice-second-session')->exists())->toBeFalse()
        ->and(DB::table('sessions')->where('id', 'bob-session')->exists())->toBeTrue();
});
