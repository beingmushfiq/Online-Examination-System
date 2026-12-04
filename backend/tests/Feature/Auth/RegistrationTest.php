<?php

use App\Enums\AccountStatus;
use App\Enums\AuditAction;
use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Support\Facades\Hash;

test('student registers with valid payload and receives active student account', function (): void {
    $response = $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/register', [
        'name' => 'Farhana Karim',
        'email' => 'Farhana.Karim@Example.com',
        'password' => 'StrongPass123',
        'password_confirmation' => 'StrongPass123',
    ]);

    $response->assertCreated()
        ->assertJsonPath('success', true)
        ->assertJsonPath('data.user.email', 'farhana.karim@example.com')
        ->assertJsonPath('data.user.role', 'student')
        ->assertJsonPath('data.user.status', 'active')
        ->assertJsonStructure(['meta' => ['request_id', 'server_time']]);

    $user = User::query()->where('email', 'farhana.karim@example.com')->firstOrFail();
    expect($user->role)->toBe(UserRole::Student)
        ->and($user->status)->toBe(AccountStatus::Active)
        ->and($user->password)->not->toBe('StrongPass123')
        ->and(Hash::check('StrongPass123', $user->password))->toBeTrue()
        ->and(strlen($user->public_id))->toBe(26);

    expect(AuditLog::query()->where('action', AuditAction::AuthRegistered->value)->count())->toBe(1);
});

test('registration rejects duplicate email', function (): void {
    User::factory()->create(['email' => 'taken@example.com']);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/register', [
        'name' => 'Duplicate User',
        'email' => 'taken@example.com',
        'password' => 'StrongPass123',
        'password_confirmation' => 'StrongPass123',
    ])->assertStatus(422)
        ->assertJsonPath('success', false)
        ->assertJsonPath('code', 'VALIDATION_FAILED')
        ->assertJsonStructure(['errors' => ['email']]);
});

test('registration rejects weak passwords', function (): void {
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/register', [
        'name' => 'Weak Pass',
        'email' => 'weak@example.com',
        'password' => 'short1A',
        'password_confirmation' => 'short1A',
    ])->assertStatus(422)
        ->assertJsonPath('code', 'VALIDATION_FAILED')
        ->assertJsonStructure(['errors' => ['password']]);
});

test('registration ignores mass-assignment role escalation attempts', function (): void {
    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/register', [
        'name' => 'Attacker',
        'email' => 'attacker@example.com',
        'password' => 'StrongPass123',
        'password_confirmation' => 'StrongPass123',
        'role' => 'admin',
        'status' => 'suspended',
    ])->assertCreated()
        ->assertJsonPath('data.user.role', 'student')
        ->assertJsonPath('data.user.status', 'active');

    $user = User::query()->where('email', 'attacker@example.com')->firstOrFail();
    expect($user->role)->toBe(UserRole::Student)
        ->and($user->status)->toBe(AccountStatus::Active);
});
