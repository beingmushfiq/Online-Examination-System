<?php

namespace App\Domain\Scoring;

use InvalidArgumentException;

final class ScoreCalculator
{
    private const VALID_OPTIONS = ['A', 'B', 'C', 'D'];

    /**
     * Evaluate an attempt's answers deterministically using integer hundredths of marks.
     *
     * @param  list<array{
     *   key: int|string,
     *   correct_answer: string,
     *   selected_option: string|null,
     *   marks: string|int|float,
     *   negative_marks: string|int|float
     * }>  $items
     * @return array{
     *   score: string,
     *   total_marks: string,
     *   percentage: string,
     *   passed: bool,
     *   correct_count: int,
     *   incorrect_count: int,
     *   unanswered_count: int,
     *   evaluations: list<array{key: int|string, is_correct: bool, marks_awarded: string}>
     * }
     */
    public function evaluate(
        array $items,
        string|int|float $passMarks,
        bool $negativeMarkingEnabled = false,
        bool $scoreFloorZero = true,
    ): array {
        if ($items === []) {
            throw new InvalidArgumentException('Cannot calculate score for an empty question set.');
        }

        $passCents = $this->toCents($passMarks);
        if ($passCents < 0) {
            throw new InvalidArgumentException('Pass marks cannot be negative.');
        }

        $totalMarksCents = 0;
        $rawScoreCents = 0;
        $correctCount = 0;
        $incorrectCount = 0;
        $unansweredCount = 0;
        $evaluations = [];

        foreach ($items as $item) {
            $correctAnswer = strtoupper(trim($item['correct_answer']));
            if (! in_array($correctAnswer, self::VALID_OPTIONS, true)) {
                throw new InvalidArgumentException('Invalid correct answer option in evaluation snapshot.');
            }

            $selected = $item['selected_option'] !== null ? strtoupper(trim($item['selected_option'])) : null;
            if ($selected === '') {
                $selected = null;
            }
            if ($selected !== null && ! in_array($selected, self::VALID_OPTIONS, true)) {
                throw new InvalidArgumentException("Invalid selected option '{$selected}'.");
            }

            $marksCents = $this->toCents($item['marks']);
            $negCents = $this->toCents($item['negative_marks']);

            if ($marksCents <= 0) {
                throw new InvalidArgumentException('Question marks must be greater than zero.');
            }
            if ($negCents < 0 || $negCents > $marksCents) {
                throw new InvalidArgumentException('Negative marks must be between 0 and question marks.');
            }

            $totalMarksCents += $marksCents;

            if ($selected === null) {
                $unansweredCount++;
                $evaluations[] = [
                    'key' => $item['key'],
                    'is_correct' => false,
                    'marks_awarded' => '0.00',
                ];

                continue;
            }

            if ($selected === $correctAnswer) {
                $correctCount++;
                $rawScoreCents += $marksCents;
                $evaluations[] = [
                    'key' => $item['key'],
                    'is_correct' => true,
                    'marks_awarded' => $this->formatCents($marksCents),
                ];

                continue;
            }

            $incorrectCount++;
            $penaltyCents = $negativeMarkingEnabled ? $negCents : 0;
            $rawScoreCents -= $penaltyCents;
            $evaluations[] = [
                'key' => $item['key'],
                'is_correct' => false,
                'marks_awarded' => $this->formatCents(-$penaltyCents),
            ];
        }

        if ($passCents > $totalMarksCents) {
            throw new InvalidArgumentException('Pass marks cannot exceed total marks.');
        }

        $finalScoreCents = $scoreFloorZero ? max(0, $rawScoreCents) : $rawScoreCents;
        $percentageCents = $this->computePercentageCents($finalScoreCents, $totalMarksCents);

        return [
            'score' => $this->formatCents($finalScoreCents),
            'total_marks' => $this->formatCents($totalMarksCents),
            'percentage' => $this->formatCents($percentageCents),
            'passed' => $finalScoreCents >= $passCents,
            'correct_count' => $correctCount,
            'incorrect_count' => $incorrectCount,
            'unanswered_count' => $unansweredCount,
            'evaluations' => $evaluations,
        ];
    }

    public function toCents(string|int|float $value): int
    {
        if (is_int($value)) {
            return $value * 100;
        }

        if (is_float($value)) {
            if (! is_finite($value)) {
                throw new InvalidArgumentException('Mark value must be finite.');
            }

            return (int) round($value * 100, 0, PHP_ROUND_HALF_UP);
        }

        $trimmed = trim($value);
        if (! is_numeric($trimmed)) {
            throw new InvalidArgumentException("Non-numeric mark value '{$value}'.");
        }

        return (int) round(((float) $trimmed) * 100, 0, PHP_ROUND_HALF_UP);
    }

    public function formatCents(int $cents): string
    {
        $sign = $cents < 0 ? '-' : '';
        $abs = abs($cents);
        $whole = intdiv($abs, 100);
        $frac = $abs % 100;

        return sprintf('%s%d.%02d', $sign, $whole, $frac);
    }

    /**
     * Exact half-up rounding of (score / totalMarks * 100) to 2 decimal places (basis points).
     */
    private function computePercentageCents(int $scoreCents, int $totalMarksCents): int
    {
        if ($scoreCents <= 0) {
            // Preserve negative percentage when floor-at-zero is disabled.
            if ($scoreCents === 0) {
                return 0;
            }

            return -$this->roundHalfUpDiv(abs($scoreCents) * 10000, $totalMarksCents);
        }

        return $this->roundHalfUpDiv($scoreCents * 10000, $totalMarksCents);
    }

    private function roundHalfUpDiv(int $numerator, int $denominator): int
    {
        $quotient = intdiv($numerator, $denominator);
        $remainder = $numerator % $denominator;

        if ($remainder * 2 >= $denominator) {
            $quotient++;
        }

        return $quotient;
    }
}
