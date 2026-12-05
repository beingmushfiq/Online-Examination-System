<?php

namespace App\Http\Requests\Admin;

use App\Enums\AuditOutcome;
use App\Http\Requests\Concerns\FilterQueryRequest;
use Illuminate\Validation\Rule;

final class FilterAuditLogsRequest extends FilterQueryRequest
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
        return [
            'action' => ['nullable', 'string', 'max:120'],
            'outcome' => ['nullable', 'string', Rule::enum(AuditOutcome::class)],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
