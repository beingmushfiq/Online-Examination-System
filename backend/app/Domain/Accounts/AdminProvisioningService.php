<?php

namespace App\Domain\Accounts;

use App\Domain\Audit\AuditLogger;
use App\Enums\AccountStatus;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\UserRole;
use App\Models\User;

final class AdminProvisioningService
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    public function createAdmin(string $name, string $email, string $password, User $actor): User
    {
        $admin = new User;
        $admin->name = trim($name);
        $admin->email = mb_strtolower(trim($email));
        $admin->password = $password;
        $admin->role = UserRole::Admin;
        $admin->status = AccountStatus::Active;
        $admin->save();

        $this->auditLogger->record(
            AuditAction::AccountAdminProvisioned,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'user',
            targetPublicId: $admin->public_id,
            reason: 'Admin Studio sudo provisioning',
            metadata: ['channel' => 'admin_studio'],
        );

        return $admin;
    }
}
