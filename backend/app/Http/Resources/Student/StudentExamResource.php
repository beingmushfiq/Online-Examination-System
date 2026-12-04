<?php

namespace App\Http\Resources\Student;

use App\Domain\Exams\ExamAvailability;
use App\Enums\AttemptStatus;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\ExamVersion;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Student-facing examination catalogue / detail resource.
 * Never includes answer keys or draft versions.
 *
 * @mixin Exam
 */
final class StudentExamResource extends JsonResource
{
    public function __construct(
        Exam $resource,
        private readonly ?int $usedAttempts = null,
        private readonly ?string $activeAttemptPublicId = null,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var Exam $exam */
        $exam = $this->resource;
        /** @var ExamVersion|null $version */
        $version = $exam->currentVersion;

        $availability = app(ExamAvailability::class);
        $now = CarbonImmutable::now('UTC');
        $state = $availability->resolveState($exam, $now);

        $used = $this->usedAttempts;
        $activeId = $this->activeAttemptPublicId;

        if ($used === null && $request->user() !== null) {
            $userId = $request->user()->id;
            $used = ExamAttempt::query()
                ->where('user_id', $userId)
                ->where('exam_id', $exam->id)
                ->where('status', '!=', AttemptStatus::Voided->value)
                ->count();

            $activeId = ExamAttempt::query()
                ->where('user_id', $userId)
                ->where('exam_id', $exam->id)
                ->where('status', AttemptStatus::InProgress->value)
                ->value('public_id');
        }

        $usedCount = $used ?? 0;
        $remaining = max(0, $exam->max_attempts - $usedCount);

        return [
            'id' => $exam->public_id,
            'slug' => $exam->slug,
            'title' => $version !== null ? $version->title : 'Examination',
            'description' => $version?->description,
            'instructions' => $version?->instructions,
            'duration_minutes' => $version !== null ? $version->duration_minutes : 0,
            'question_count' => $version !== null ? $version->versionQuestions()->count() : 0,
            'total_marks' => $version !== null ? $version->total_marks : '0.00',
            'pass_marks' => $version !== null ? $version->pass_marks : '0.00',
            'negative_marking_enabled' => $version !== null ? $version->negative_marking_enabled : false,
            'result_release_policy' => $version?->result_release_policy->value,
            'availability_state' => $state,
            'can_start' => $state === 'available' && ($remaining > 0 || $activeId !== null),
            'available_from' => $exam->available_from?->toIso8601ZuluString(),
            'available_until' => $exam->available_until?->toIso8601ZuluString(),
            'hard_cutoff' => $exam->hard_cutoff,
            'max_attempts' => $exam->max_attempts,
            'attempts_used' => $usedCount,
            'attempts_remaining' => $remaining,
            'active_attempt_id' => $activeId,
        ];
    }
}
