<?php

namespace App\Console\Commands;

use App\Domain\Audit\AuditLogger;
use App\Domain\Auth\PasswordPolicy;
use App\Enums\AccountStatus;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

final class CreateAdminCommand extends Command
{
    protected $signature = 'oes:admin:create
        {--name= : Full name of the administrator}
        {--email= : Email address of the administrator}
        {--password= : Password (omit to prompt securely)}';

    protected $description = 'Provision a trusted administrator account from the server CLI.';

    public function handle(AuditLogger $auditLogger): int
    {
        $name = $this->option('name') ?: $this->ask('Administrator full name');
        $email = $this->option('email') ?: $this->ask('Administrator email');
        $password = $this->option('password') ?: $this->secret('Administrator password (min 10 chars, mixed case + number)');

        $email = is_string($email) ? mb_strtolower(trim($email)) : '';
        $name = is_string($name) ? trim($name) : '';

        $validator = Validator::make(
            ['name' => $name, 'email' => $email, 'password' => $password],
            [
                'name' => ['required', 'string', 'min:2', 'max:120'],
                'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
                'password' => ['required', 'string', PasswordPolicy::rule()],
            ]
        );

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        $admin = new User;
        $admin->name = $name;
        $admin->email = $email;
        $admin->password = (string) $password;
        $admin->role = UserRole::Admin;
        $admin->status = AccountStatus::Active;
        $admin->save();

        $auditLogger->record(
            AuditAction::AccountAdminProvisioned,
            AuditOutcome::Success,
            actor: null,
            targetType: 'user',
            targetPublicId: $admin->public_id,
            reason: 'CLI provisioning via oes:admin:create',
            metadata: ['channel' => 'cli'],
        );

        $this->info("Administrator created: {$admin->email} (public_id: {$admin->public_id})");

        return self::SUCCESS;
    }
}
