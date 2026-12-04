<?php

namespace App\Enums;

enum AccountStatus: string
{
    case PendingVerification = 'pending_verification';
    case Active = 'active';
    case Suspended = 'suspended';
    case Deactivated = 'deactivated';

    public function canTransitionTo(self $target): bool
    {
        return match ($this) {
            self::PendingVerification => in_array($target, [self::Active, self::Deactivated], true),
            self::Active => in_array($target, [self::Suspended, self::Deactivated], true),
            self::Suspended => in_array($target, [self::Active, self::Deactivated], true),
            self::Deactivated => false,
        };
    }

    public function canAuthenticate(): bool
    {
        return $this === self::Active;
    }
}
