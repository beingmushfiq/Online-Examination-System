<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

final class UpdateExamOperationalRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isAdmin() ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $untilRules = ['nullable', 'date'];
        if ($this->filled('available_from') && $this->filled('available_until')) {
            $untilRules[] = 'after:available_from';
        }

        return [
            'available_from' => ['nullable', 'date'],
            'available_until' => $untilRules,
            'hard_cutoff' => ['sometimes', 'boolean'],
            'max_attempts' => ['sometimes', 'integer', 'min:1', 'max:20'],
        ];
    }
}
