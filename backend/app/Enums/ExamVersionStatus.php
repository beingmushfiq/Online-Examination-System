<?php

namespace App\Enums;

enum ExamVersionStatus: string
{
    case Draft = 'draft';
    case Published = 'published';
    case Superseded = 'superseded';

    public function isImmutable(): bool
    {
        return $this !== self::Draft;
    }
}
