<?php

namespace App\Domain\Support;

final class SqlLike
{
    /**
     * Escape LIKE metacharacters using `!` so user search input works identically on MySQL and SQLite.
     */
    public static function escape(string $value): string
    {
        return str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $value);
    }

    /**
     * Build a substring match pattern with escaped LIKE metacharacters.
     */
    public static function containsPattern(string $value): string
    {
        return '%'.self::escape($value).'%';
    }

    /**
     * Return a qualified SQL predicate fragment compatible with ANSI LIKE ... ESCAPE '!'.
     */
    public static function expression(string $qualifiedColumn): string
    {
        return "{$qualifiedColumn} LIKE ? ESCAPE '!'";
    }
}
