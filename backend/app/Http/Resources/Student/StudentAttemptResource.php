<?php

namespace App\Http\Resources\Student;

use App\Models\ExamAttempt;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ExamAttempt
 */
final class StudentAttemptResource extends JsonResource
{
    public function __construct(
        ExamAttempt $resource,
        private readonly ?string $leaseToken = null,
        private readonly bool $leaseConflict = false,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var ExamAttempt $attempt */
        $attempt = $this->resource;
        $version = $attempt->version;

        return [
            'id' => $attempt->public_id,
            'exam_id' => $attempt->exam?->public_id,
            'exam_title' => $version?->title,
            'attempt_number' => $attempt->attempt_number,
            'status' => $attempt->status->value,
            'started_at' => $attempt->started_at->toIso8601ZuluString(),
            'expires_at' => $attempt->expires_at->toIso8601ZuluString(),
            'submitted_at' => $attempt->submitted_at?->toIso8601ZuluString(),
            'finalized_at' => $attempt->finalized_at?->toIso8601ZuluString(),
            'negative_marking_enabled' => $version !== null ? $version->negative_marking_enabled : false,
            'total_marks' => $version !== null ? $version->total_marks : '0.00',
            'lease_token' => $this->leaseToken,
            'lease_conflict' => $this->leaseConflict,
            'lease_expires_at' => $attempt->lease_expires_at?->toIso8601ZuluString(),
            'questions' => StudentAttemptQuestionResource::collection($attempt->attemptQuestions)->resolve($request),
            'result_id' => $attempt->result?->public_id,
        ];
    }
}
