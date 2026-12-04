<?php

namespace App\Http\Resources\Admin;

use App\Models\ExamVersion;
use App\Models\ExamVersionQuestion;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ExamVersion
 */
final class AdminExamVersionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var ExamVersion $version */
        $version = $this->resource;

        return [
            'id' => $version->public_id,
            'version_number' => $version->version_number,
            'status' => $version->status->value,
            'title' => $version->title,
            'description' => $version->description,
            'instructions' => $version->instructions,
            'duration_minutes' => $version->duration_minutes,
            'total_marks' => $version->total_marks,
            'pass_marks' => $version->pass_marks,
            'shuffle_questions' => $version->shuffle_questions,
            'shuffle_options' => $version->shuffle_options,
            'negative_marking_enabled' => $version->negative_marking_enabled,
            'score_floor_zero' => $version->score_floor_zero,
            'result_release_policy' => $version->result_release_policy->value,
            'show_score_after_submission' => $version->show_score_after_submission,
            'show_correct_answers' => $version->show_correct_answers,
            'published_at' => $version->published_at?->toIso8601ZuluString(),
            'questions' => $this->whenLoaded('versionQuestions', function () use ($version): array {
                return $version->versionQuestions->map(function (ExamVersionQuestion $vq): array {
                    $q = $vq->question;

                    return [
                        'id' => $vq->public_id,
                        'question_id' => $q?->public_id,
                        'sort_order' => $vq->sort_order,
                        'marks' => $vq->marks,
                        'negative_marks' => $vq->negative_marks,
                        'question_text' => $vq->question_text_snapshot ?? $q?->question_text,
                        'difficulty' => $vq->difficulty_snapshot !== null
                            ? $vq->difficulty_snapshot->value
                            : ($q !== null ? $q->difficulty->value : null),
                        'category_name' => $vq->category_name_snapshot ?? $q?->category?->name,
                    ];
                })->values()->all();
            }),
        ];
    }
}
