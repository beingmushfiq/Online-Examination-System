<?php

namespace App\Http\Requests\Student;

use App\Http\Requests\Concerns\FilterQueryRequest;
use Illuminate\Validation\Rule;

final class FilterStudentExamsRequest extends FilterQueryRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isStudent() ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:200'],
            'availability' => ['nullable', 'string', Rule::in(['available', 'upcoming', 'ended'])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
