<?php

namespace App\Http\Requests\Admin;

use App\Enums\AccountStatus;
use App\Http\Requests\Concerns\FilterQueryRequest;
use Illuminate\Validation\Rule;

final class FilterStudentsRequest extends FilterQueryRequest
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
            'search' => ['nullable', 'string', 'max:200'],
            'status' => ['nullable', 'string', Rule::enum(AccountStatus::class)],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
