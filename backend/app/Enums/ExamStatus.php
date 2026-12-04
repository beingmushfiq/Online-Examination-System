<?php

namespace App\Enums;

enum ExamStatus: string
{
    case Draft = 'draft';
    case Published = 'published';
    case Closed = 'closed';
    case Archived = 'archived';

    public function canTransitionTo(self $target): bool
    {
        return match ($this) {
            self::Draft => $target === self::Published,
            self::Published => in_array($target, [self::Published, self::Closed, self::Archived], true),
            self::Closed => in_array($target, [self::Published, self::Archived], true),
            self::Archived => false,
        };
    }
}
