<?php

namespace App\Http\Requests\Admin;

use App\Enums\ResultVisibility;
use App\Http\Requests\Concerns\FilterQueryRequest;
use Illuminate\Validation\Rule;

final class FilterResultsRequest extends FilterQueryRequest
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
            'exam_id' => ['nullable', 'string', 'max:36'],
            'visibility' => ['nullable', 'string', Rule::enum(ResultVisibility::class)],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
