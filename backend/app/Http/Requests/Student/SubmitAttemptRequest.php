<?php

namespace App\Http\Requests\Student;

use App\Enums\FinalizationReason;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class SubmitAttemptRequest extends FormRequest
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
            'trigger' => ['sometimes', 'string', Rule::in([FinalizationReason::Manual->value, FinalizationReason::ClientTimer->value])],
        ];
    }
}
