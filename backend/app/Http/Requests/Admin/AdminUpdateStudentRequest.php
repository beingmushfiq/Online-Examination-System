<?php

namespace App\Http\Requests\Admin;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class AdminUpdateStudentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        foreach (['name', 'student_id', 'phone', 'department', 'batch'] as $field) {
            $value = $this->input($field);
            if (is_string($value)) {
                $trimmed = trim($value);
                $this->merge([$field => $trimmed === '' && $field !== 'name' ? null : $trimmed]);
            }
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $target = $this->route('user');
        $uniqueStudentId = $target instanceof User
            ? Rule::unique('users', 'student_id')->ignore($target->id)
            : Rule::unique('users', 'student_id');

        return [
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'student_id' => ['nullable', 'string', 'max:40', $uniqueStudentId],
            'phone' => ['nullable', 'string', 'max:32'],
            'department' => ['nullable', 'string', 'max:120'],
            'batch' => ['nullable', 'string', 'max:60'],
        ];
    }
}
