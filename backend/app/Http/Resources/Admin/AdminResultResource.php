<?php

namespace App\Http\Resources\Admin;

use App\Models\Result;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Result
 */
final class AdminResultResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var Result $result */
        $result = $this->resource;

        return [
            'id' => $result->public_id,
            'attempt_id' => $result->attempt?->public_id,
            'attempt_number' => $result->attempt?->attempt_number,
            'attempt_status' => $result->attempt?->status->value,
            'finalization_reason' => $result->attempt?->finalization_reason?->value,
            'student' => $result->user ? [
                'id' => $result->user->public_id,
                'student_id' => $result->user->student_id,
                'name' => $result->user->name,
                'email' => $result->user->email,
                'avatar_url' => $result->user->avatarUrl(),
                'status' => $result->user->status->value,
            ] : null,
            'exam' => $result->exam ? [
                'id' => $result->exam->public_id,
                'slug' => $result->exam->slug,
                'title' => $result->version?->title,
                'version_number' => $result->version?->version_number,
            ] : null,
            'score' => $result->score,
            'total_marks' => $result->total_marks,
            'percentage' => $result->percentage,
            'passed' => $result->passed,
            'correct_count' => $result->correct_count,
            'incorrect_count' => $result->incorrect_count,
            'unanswered_count' => $result->unanswered_count,
            'visibility' => $result->visibility->value,
            'visibility_reason' => $result->visibility_reason,
            'submitted_at' => $result->submitted_at->toIso8601ZuluString(),
            'released_at' => $result->released_at?->toIso8601ZuluString(),
        ];
    }
}
