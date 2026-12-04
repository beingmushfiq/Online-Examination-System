<?php

namespace App\Enums;

enum QuestionStatus: string
{
    case Draft = 'draft';
    case Active = 'active';
    case Archived = 'archived';

    public function canTransitionTo(self $target): bool
    {
        return match ($this) {
            self::Draft => in_array($target, [self::Active, self::Archived], true),
            self::Active => $target === self::Archived,
            self::Archived => $target === self::Active,
        };
    }
}
