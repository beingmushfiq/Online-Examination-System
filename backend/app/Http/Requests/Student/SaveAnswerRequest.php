<?php

namespace App\Http\Requests\Student;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class SaveAnswerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'selected_option' => ['nullable', 'string', Rule::in(['A', 'B', 'C', 'D', 'a', 'b', 'c', 'd'])],
            'base_revision' => ['required', 'integer', 'min:0'],
        ];
    }
}
