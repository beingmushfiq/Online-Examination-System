<?php

namespace App\Http\Resources\Admin;

use App\Models\Question;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Question
 */
final class AdminQuestionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var Question $question */
        $question = $this->resource;

        return [
            'id' => $question->public_id,
            'category' => $question->category ? [
                'id' => $question->category->public_id,
                'name' => $question->category->name,
            ] : null,
            'question_text' => $question->question_text,
            'option_a' => $question->option_a,
            'option_b' => $question->option_b,
            'option_c' => $question->option_c,
            'option_d' => $question->option_d,
            'correct_answer' => $question->correct_answer,
            'explanation' => $question->explanation,
            'difficulty' => $question->difficulty->value,
            'status' => $question->status->value,
            'created_at' => $question->created_at->toIso8601ZuluString(),
            'updated_at' => $question->updated_at->toIso8601ZuluString(),
        ];
    }
}
