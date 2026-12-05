<?php

namespace App\Domain\Support;

final class CsvSanitizer
{
    /**
     * Neutralize spreadsheet formula-injection payloads (OWASP CSV Injection mitigation)
     * before emitting cells into exported CSV documents.
     */
    public static function sanitizeCell(string|int|float|bool|null $value): string
    {
        if ($value === null) {
            return '';
        }

        if (is_bool($value)) {
            return $value ? 'true' : 'false';
        }

        $text = (string) $value;
        $trimmedLeft = ltrim($text, " \x00..\x1F");
        if ($trimmedLeft !== '' && str_contains("=+-@\t\r", $trimmedLeft[0])) {
            return "'".$text;
        }

        return $text;
    }

    /**
     * Format a single row array into an RFC 4180 CSV line using an in-memory stream.
     *
     * @param  list<string|int|float|bool|null>  $cells
     */
    public static function encodeRow(array $cells): string
    {
        $handle = fopen('php://temp', 'r+b');
        if ($handle === false) {
            return '';
        }

        fputcsv($handle, array_map(self::sanitizeCell(...), $cells));
        rewind($handle);
        $line = stream_get_contents($handle);
        fclose($handle);

        return $line === false ? '' : $line;
    }
}
