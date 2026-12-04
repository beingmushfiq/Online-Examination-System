<?php

namespace App\Enums;

enum AttemptStatus: string
{
    case InProgress = 'in_progress';
    case Submitted = 'submitted';
    case AutoSubmitted = 'auto_submitted';
    case Voided = 'voided';

    public function isTerminal(): bool
    {
        return $this !== self::InProgress;
    }

    public function canTransitionTo(self $target): bool
    {
        if ($this !== self::InProgress) {
            return false;
        }

        return in_array($target, [self::Submitted, self::AutoSubmitted, self::Voided], true);
    }
}
