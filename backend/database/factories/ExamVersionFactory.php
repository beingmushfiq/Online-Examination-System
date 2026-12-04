<?php

namespace Database\Factories;

use App\Enums\ExamVersionStatus;
use App\Enums\ResultReleasePolicy;
use App\Models\Exam;
use App\Models\ExamVersion;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<ExamVersion>
 */
class ExamVersionFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'public_id' => (string) Str::ulid(),
            'exam_id' => Exam::factory(),
            'version_number' => 1,
            'status' => ExamVersionStatus::Draft,
            'title' => fake()->sentence(4),
            'description' => fake()->paragraph(),
            'instructions' => 'Read every question carefully before answering.',
            'duration_minutes' => 30,
            'total_marks' => '0.00',
            'pass_marks' => '0.00',
            'shuffle_questions' => false,
            'shuffle_options' => false,
            'negative_marking_enabled' => false,
            'score_floor_zero' => true,
            'result_release_policy' => ResultReleasePolicy::Immediate,
            'show_score_after_submission' => true,
            'show_correct_answers' => false,
        ];
    }
}
