<?php

namespace App\Http\Requests\Admin;

use App\Enums\ResultReleasePolicy;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StoreExamRequest extends FormRequest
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
            'title' => ['required', 'string', 'min:3', 'max:200'],
            'description' => ['nullable', 'string', 'max:5000'],
            'instructions' => ['nullable', 'string', 'max:10000'],
            'duration_minutes' => ['required', 'integer', 'min:1', 'max:600'],
            'pass_marks' => ['sometimes', 'numeric', 'min:0'],
            'available_from' => ['nullable', 'date'],
            'available_until' => ['nullable', 'date', 'after:available_from'],
            'hard_cutoff' => ['sometimes', 'boolean'],
            'max_attempts' => ['sometimes', 'integer', 'min:1', 'max:20'],
            'shuffle_questions' => ['sometimes', 'boolean'],
            'shuffle_options' => ['sometimes', 'boolean'],
            'negative_marking_enabled' => ['sometimes', 'boolean'],
            'score_floor_zero' => ['sometimes', 'boolean'],
            'result_release_policy' => ['sometimes', 'string', Rule::enum(ResultReleasePolicy::class)],
            'show_score_after_submission' => ['sometimes', 'boolean'],
            'show_correct_answers' => ['sometimes', 'boolean'],
            'questions' => ['sometimes', 'array'],
            'questions.*.question_public_id' => ['required_with:questions', 'string'],
            'questions.*.marks' => ['sometimes', 'numeric', 'min:0.01', 'max:1000'],
            'questions.*.negative_marks' => ['sometimes', 'numeric', 'min:0', 'max:1000'],
        ];
    }
}
