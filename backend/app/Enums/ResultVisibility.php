<?php

namespace App\Enums;

enum ResultVisibility: string
{
    case PendingRelease = 'pending_release';
    case Released = 'released';
    case Withheld = 'withheld';

    public function canTransitionTo(self $target): bool
    {
        return match ($this) {
            self::PendingRelease => in_array($target, [self::Released, self::Withheld], true),
            self::Released => $target === self::Withheld,
            self::Withheld => $target === self::Released,
        };
    }
}
