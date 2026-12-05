<?php

use App\Models\User;
use Database\Seeders\DatabaseSeeder;

test('student logs in, regenerates session, accesses /me, and logs out cleanly', function (): void {
    $user = User::factory()->create([
        'email' => 'student@example.com',
        'password' => 'StudentPass123',
    ]);

    $login = $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => 'student@example.com',
        'password' => 'StudentPass123',
    ]);

    $login->assertOk()
        ->assertJsonPath('success', true)
        ->assertJsonPath('data.mfa_required', false)
        ->assertJsonPath('data.user.id', $user->public_id);

    $this->withHeaders(spaHeaders())->getJson('/api/v1/me')
        ->assertOk()
        ->assertJsonPath('data.user.email', 'student@example.com');

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/logout')
        ->assertOk();

    $this->app['auth']->forgetGuards();

    $this->withHeaders(spaHeaders())->getJson('/api/v1/me')
        ->assertStatus(401)
        ->assertJsonPath('code', 'UNAUTHENTICATED');
});

test('invalid credentials return generic 401 for existing and unknown emails', function (): void {
    User::factory()->create(['email' => 'exists@example.com', 'password' => 'CorrectPass123']);

    $r1 = $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => 'exists@example.com',
        'password' => 'WrongPass123',
    ])->assertStatus(401);

    $r2 = $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => 'nobody@example.com',
        'password' => 'WrongPass123',
    ])->assertStatus(401);

    expect($r1->json('message'))->toBe($r2->json('message'))
        ->and($r1->json('code'))->toBe('INVALID_CREDENTIALS');
});

test('suspended and deactivated accounts are rejected on login', function (): void {
    User::factory()->suspended()->create(['email' => 'sus@example.com', 'password' => 'StudentPass123']);
    User::factory()->deactivated()->create(['email' => 'deact@example.com', 'password' => 'StudentPass123']);

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => 'sus@example.com',
        'password' => 'StudentPass123',
    ])->assertStatus(403)->assertJsonPath('code', 'ACCOUNT_SUSPENDED');

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => 'deact@example.com',
        'password' => 'StudentPass123',
    ])->assertStatus(403)->assertJsonPath('code', 'ACCOUNT_DEACTIVATED');
});

test('repeated failed logins trigger progressive lockout', function (): void {
    User::factory()->create(['email' => 'victim@example.com', 'password' => 'CorrectPass123']);

    for ($i = 0; $i < 5; $i++) {
        $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
            'email' => 'victim@example.com',
            'password' => 'WrongPass123',
        ])->assertStatus(401);
    }

    $locked = $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => 'victim@example.com',
        'password' => 'CorrectPass123',
    ]);

    $locked->assertStatus(429)
        ->assertJsonPath('code', 'RATE_LIMITED')
        ->assertHeader('Retry-After');
});

test('DatabaseSeeder provisions documented team students and Super Admin dev accounts cleanly', function (): void {
    $this->seed(DatabaseSeeder::class);

    foreach ([
        ['toufiq@gmail.com', 'Khandaker Mostafizur Rahman', '2233081416'],
        ['noorjahan@gmail.com', 'Noorjahan Khatun', '2233081401'],
        ['sumaiya@gmail.com', 'Sumaiya', '2241081241'],
    ] as [$email, $name, $studentId]) {
        $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
            'email' => $email,
            'password' => '12345678',
        ])->assertOk()
            ->assertJsonPath('data.user.role', 'student')
            ->assertJsonPath('data.user.name', $name)
            ->assertJsonPath('data.user.student_id', $studentId);

        $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/logout')->assertOk();
        $this->app['auth']->forgetGuards();
    }

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => 'admin@gmail.com',
        'password' => '12345678',
    ])->assertOk()->assertJsonPath('data.user.role', 'admin');
});

test('repeated failed logins do not lock out when login_lockout is disabled for local development', function (): void {
    config()->set('oes.login_lockout.enabled', false);

    User::factory()->create(['email' => 'devstudent@example.com', 'password' => 'CorrectPass123']);

    for ($i = 0; $i < 6; $i++) {
        $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
            'email' => 'devstudent@example.com',
            'password' => 'WrongPass123',
        ])->assertStatus(401);
    }

    $this->withHeaders(spaHeaders())->postJson('/api/v1/auth/login', [
        'email' => 'devstudent@example.com',
        'password' => 'CorrectPass123',
    ])->assertOk()
        ->assertJsonPath('data.user.email', 'devstudent@example.com');
});
