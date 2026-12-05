<?php

namespace App\Http\Requests\Concerns;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Base request for list/export query validation with normalized pagination and search extraction.
 */
abstract class FilterQueryRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $normalized = [];
        foreach ($this->query() as $key => $value) {
            if (is_string($value)) {
                $trimmed = trim($value);
                $normalized[$key] = $trimmed === '' ? null : $trimmed;
            }
        }

        if ($normalized !== []) {
            $this->merge($normalized);
        }
    }

    public function searchTerm(): string
    {
        $value = $this->validated('search');

        return is_string($value) ? trim($value) : '';
    }

    public function trimmedString(string $key): string
    {
        $value = $this->validated($key);

        return is_string($value) ? trim($value) : '';
    }

    public function perPage(int $default = 15, int $max = 50): int
    {
        $raw = $this->validated('per_page');
        $parsed = is_numeric($raw) ? (int) $raw : $default;

        return min($max, max(1, $parsed));
    }
}
