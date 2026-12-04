<?php

namespace App\Http\Resources\Admin;

use App\Domain\Exams\ExamAvailability;
use App\Models\Exam;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Exam
 */
final class AdminExamResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var Exam $exam */
        $exam = $this->resource;
        $availability = app(ExamAvailability::class)->resolveState($exam, CarbonImmutable::now('UTC'));

        return [
            'id' => $exam->public_id,
            'slug' => $exam->slug,
            'status' => $exam->status->value,
            'availability_state' => $availability,
            'available_from' => $exam->available_from?->toIso8601ZuluString(),
            'available_until' => $exam->available_until?->toIso8601ZuluString(),
            'hard_cutoff' => $exam->hard_cutoff,
            'max_attempts' => $exam->max_attempts,
            'closed_at' => $exam->closed_at?->toIso8601ZuluString(),
            'archived_at' => $exam->archived_at?->toIso8601ZuluString(),
            'attempts_count' => $this->whenCounted('attempts'),
            'current_version' => $exam->relationLoaded('currentVersion') && $exam->currentVersion !== null
                ? (new AdminExamVersionResource($exam->currentVersion))->resolve($request)
                : null,
            'versions' => $this->whenLoaded('versions', fn () => AdminExamVersionResource::collection($exam->versions)->resolve($request)),
            'created_at' => $exam->created_at->toIso8601ZuluString(),
        ];
    }
}
