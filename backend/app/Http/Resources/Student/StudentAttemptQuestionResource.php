<?php

namespace App\Http\Resources\Student;

use App\Models\AttemptAnswer;
use App\Models\AttemptQuestion;
use App\Models\ExamVersionQuestion;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Student-facing question inside an active attempt.
 * Structurally omits correct_answer_snapshot and explanation_snapshot.
 *
 * @mixin AttemptQuestion
 */
final class StudentAttemptQuestionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var AttemptQuestion $aq */
        $aq = $this->resource;
        /** @var ExamVersionQuestion $vq */
        $vq = $aq->versionQuestion;
        /** @var AttemptAnswer|null $answer */
        $answer = $aq->answer;

        $optionMap = [
            'A' => (string) $vq->option_a_snapshot,
            'B' => (string) $vq->option_b_snapshot,
            'C' => (string) $vq->option_c_snapshot,
            'D' => (string) $vq->option_d_snapshot,
        ];

        $order = str_split($aq->option_order ?: 'ABCD');
        $options = [];
        foreach ($order as $letter) {
            if (isset($optionMap[$letter])) {
                $options[] = [
                    'key' => $letter,
                    'text' => $optionMap[$letter],
                ];
            }
        }

        return [
            'id' => $aq->public_id,
            'position' => $aq->position,
            'question_text' => (string) $vq->question_text_snapshot,
            'marks' => (string) $vq->marks,
            'negative_marks' => (string) $vq->negative_marks,
            'options' => $options,
            'selected_option' => $answer?->selected_option,
            'revision' => $answer !== null ? $answer->revision : 0,
            'answered_at' => $answer?->answered_at?->toIso8601ZuluString(),
        ];
    }
}
