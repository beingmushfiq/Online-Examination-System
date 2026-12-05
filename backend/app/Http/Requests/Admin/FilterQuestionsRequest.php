<?php

namespace App\Http\Requests\Admin;

use App\Enums\Difficulty;
use App\Enums\QuestionStatus;
use App\Http\Requests\Concerns\FilterQueryRequest;
use Illuminate\Validation\Rule;

final class FilterQuestionsRequest extends FilterQueryRequest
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
            'category_id' => ['nullable', 'string', 'max:36'],
            'difficulty' => ['nullable', 'string', Rule::enum(Difficulty::class)],
            'status' => ['nullable', 'string', Rule::enum(QuestionStatus::class)],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
