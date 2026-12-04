<?php

namespace App\Http\Requests\Admin;

use App\Enums\Difficulty;
use App\Enums\QuestionStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class UpdateQuestionRequest extends FormRequest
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
            'category_id' => ['sometimes', 'string', Rule::exists('categories', 'public_id')],
            'question_text' => ['sometimes', 'string', 'min:5', 'max:5000'],
            'option_a' => ['sometimes', 'string', 'min:1', 'max:500'],
            'option_b' => ['sometimes', 'string', 'min:1', 'max:500'],
            'option_c' => ['sometimes', 'string', 'min:1', 'max:500'],
            'option_d' => ['sometimes', 'string', 'min:1', 'max:500'],
            'correct_answer' => ['sometimes', 'string', Rule::in(['A', 'B', 'C', 'D', 'a', 'b', 'c', 'd'])],
            'explanation' => ['nullable', 'string', 'max:5000'],
            'difficulty' => ['sometimes', 'string', Rule::enum(Difficulty::class)],
            'status' => ['sometimes', 'string', Rule::enum(QuestionStatus::class)],
        ];
    }
}
