<?php

namespace App\Http\Requests\Admin;

use App\Enums\Difficulty;
use App\Enums\QuestionStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StoreQuestionRequest extends FormRequest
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
            'category_id' => ['required', 'string', Rule::exists('categories', 'public_id')],
            'question_text' => ['required', 'string', 'min:5', 'max:5000'],
            'option_a' => ['required', 'string', 'min:1', 'max:500'],
            'option_b' => ['required', 'string', 'min:1', 'max:500'],
            'option_c' => ['required', 'string', 'min:1', 'max:500'],
            'option_d' => ['required', 'string', 'min:1', 'max:500'],
            'correct_answer' => ['required', 'string', Rule::in(['A', 'B', 'C', 'D', 'a', 'b', 'c', 'd'])],
            'explanation' => ['nullable', 'string', 'max:5000'],
            'difficulty' => ['required', 'string', Rule::enum(Difficulty::class)],
            'status' => ['sometimes', 'string', Rule::in([QuestionStatus::Draft->value, QuestionStatus::Active->value])],
        ];
    }
}
