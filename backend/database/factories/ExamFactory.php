<?php

namespace Database\Factories;

use App\Enums\ExamStatus;
use App\Models\Exam;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Exam>
 */
class ExamFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'public_id' => (string) Str::ulid(),
            'slug' => 'exam-'.Str::lower(Str::random(8)),
            'status' => ExamStatus::Draft,
            'hard_cutoff' => true,
            'max_attempts' => 1,
            'created_by' => User::factory()->admin(),
        ];
    }
}
