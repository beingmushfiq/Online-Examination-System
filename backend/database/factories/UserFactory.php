<?php

namespace Database\Factories;

use App\Enums\AccountStatus;
use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    protected static ?string $password;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'public_id' => (string) Str::ulid(),
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now('UTC'),
            'password' => static::$password ??= Hash::make('StudentPass123'),
            'role' => UserRole::Student,
            'status' => AccountStatus::Active,
            'remember_token' => Str::random(10),
        ];
    }

    public function admin(): static
    {
        return $this->state(fn (): array => [
            'role' => UserRole::Admin,
        ]);
    }

    public function suspended(string $reason = 'Policy violation'): static
    {
        return $this->state(fn (): array => [
            'status' => AccountStatus::Suspended,
            'status_reason' => $reason,
            'status_changed_at' => now('UTC'),
        ]);
    }

    public function deactivated(string $reason = 'Account closed'): static
    {
        return $this->state(fn (): array => [
            'status' => AccountStatus::Deactivated,
            'status_reason' => $reason,
            'status_changed_at' => now('UTC'),
        ]);
    }

    public function withMfa(string $secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'): static
    {
        return $this->state(fn (): array => [
            'mfa_secret' => $secret,
            'mfa_confirmed_at' => now('UTC'),
            'mfa_recovery_codes' => [
                Hash::make('ABCDE-12345'),
                Hash::make('FGHIJ-67890'),
            ],
        ]);
    }
}
