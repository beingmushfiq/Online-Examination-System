<?php

namespace Database\Factories;

use App\Enums\Difficulty;
use App\Enums\QuestionStatus;
use App\Models\Category;
use App\Models\Question;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Question>
 */
class QuestionFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $text = fake()->sentence(10).'?';
        $a = fake()->sentence(3);
        $b = fake()->sentence(3);
        $c = fake()->sentence(3);
        $d = fake()->sentence(3);

        return [
            'public_id' => (string) Str::ulid(),
            'category_id' => Category::factory(),
            'question_text' => $text,
            'option_a' => $a,
            'option_b' => $b,
            'option_c' => $c,
            'option_d' => $d,
            'correct_answer' => fake()->randomElement(['A', 'B', 'C', 'D']),
            'explanation' => fake()->sentence(12),
            'difficulty' => fake()->randomElement([Difficulty::Easy, Difficulty::Medium, Difficulty::Hard]),
            'status' => QuestionStatus::Active,
            'content_hash' => Question::computeContentHash($text, $a, $b, $c, $d),
            'created_by' => User::factory()->admin(),
        ];
    }

    public function draft(): static
    {
        return $this->state(fn (): array => ['status' => QuestionStatus::Draft]);
    }

    public function archived(): static
    {
        return $this->state(fn (): array => ['status' => QuestionStatus::Archived]);
    }
}
