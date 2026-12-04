<?php

namespace Database\Seeders;

use App\Enums\AccountStatus;
use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed development / E2E fixture accounts strictly outside staging and production.
     */
    public function run(): void
    {
        if (! app()->environment(['local', 'e2e', 'testing'])) {
            $this->command?->warn('DatabaseSeeder skipped: non-development environment.');

            return;
        }

        // Fixed deterministic Base32 secret used ONLY for local/E2E testing of TOTP MFA.
        $e2eTotpSecret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

        $admin = User::query()->firstOrNew(['email' => 'admin@oes.local']);
        $admin->forceFill([
            'name' => 'Dr. System Administrator',
            'password' => 'AdminPass123!',
            'role' => UserRole::Admin,
            'status' => AccountStatus::Active,
            'mfa_secret' => app()->environment('e2e') ? $e2eTotpSecret : null,
            'mfa_confirmed_at' => app()->environment('e2e') ? now('UTC') : null,
            'mfa_recovery_codes' => app()->environment('e2e') ? [Hash::make('E2E01-REC01')] : null,
        ])->save();

        $student = User::query()->firstOrNew(['email' => 'student@oes.local']);
        $student->forceFill([
            'name' => 'Amina Rahman',
            'password' => 'StudentPass123!',
            'role' => UserRole::Student,
            'status' => AccountStatus::Active,
        ])->save();

        $suspended = User::query()->firstOrNew(['email' => 'suspended@oes.local']);
        $suspended->forceFill([
            'name' => 'Suspended Student',
            'password' => 'StudentPass123!',
            'role' => UserRole::Student,
            'status' => AccountStatus::Suspended,
            'status_reason' => 'Seeded suspension fixture',
            'status_changed_at' => now('UTC'),
        ])->save();

        $this->command?->info('Seeded local/E2E demo users:');
        $this->command?->line('  Admin:     admin@oes.local / AdminPass123!');
        $this->command?->line('  Student:   student@oes.local / StudentPass123!');
        $this->command?->line('  Suspended: suspended@oes.local / StudentPass123!');
    }
}
