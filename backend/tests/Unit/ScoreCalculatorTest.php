<?php

use App\Domain\Scoring\ScoreCalculator;

test('score calculator evaluates zero correct, all correct, and all unanswered boundaries', function (): void {
    $calc = new ScoreCalculator;

    $allCorrect = $calc->evaluate([
        ['key' => 1, 'correct_answer' => 'A', 'selected_option' => 'A', 'marks' => '2.00', 'negative_marks' => '0.50'],
        ['key' => 2, 'correct_answer' => 'B', 'selected_option' => 'b', 'marks' => '3.00', 'negative_marks' => '0.50'],
    ], passMarks: '3.00');

    expect($allCorrect['score'])->toBe('5.00')
        ->and($allCorrect['total_marks'])->toBe('5.00')
        ->and($allCorrect['percentage'])->toBe('100.00')
        ->and($allCorrect['passed'])->toBeTrue()
        ->and($allCorrect['correct_count'])->toBe(2)
        ->and($allCorrect['incorrect_count'])->toBe(0)
        ->and($allCorrect['unanswered_count'])->toBe(0);

    $zeroCorrect = $calc->evaluate([
        ['key' => 1, 'correct_answer' => 'A', 'selected_option' => 'C', 'marks' => 1, 'negative_marks' => 0],
        ['key' => 2, 'correct_answer' => 'B', 'selected_option' => 'D', 'marks' => 1, 'negative_marks' => 0],
    ], passMarks: 1);

    expect($zeroCorrect['score'])->toBe('0.00')
        ->and($zeroCorrect['percentage'])->toBe('0.00')
        ->and($zeroCorrect['passed'])->toBeFalse()
        ->and($zeroCorrect['incorrect_count'])->toBe(2);

    $allUnanswered = $calc->evaluate([
        ['key' => 1, 'correct_answer' => 'A', 'selected_option' => null, 'marks' => '2.50', 'negative_marks' => '1.00'],
        ['key' => 2, 'correct_answer' => 'B', 'selected_option' => '', 'marks' => '2.50', 'negative_marks' => '1.00'],
    ], passMarks: '2.50', negativeMarkingEnabled: true);

    expect($allUnanswered['score'])->toBe('0.00')
        ->and($allUnanswered['unanswered_count'])->toBe(2)
        ->and($allUnanswered['incorrect_count'])->toBe(0);
});

test('score calculator applies negative marking only when enabled and floors at zero when configured', function (): void {
    $calc = new ScoreCalculator;

    $items = [
        ['key' => 1, 'correct_answer' => 'A', 'selected_option' => 'A', 'marks' => '1.00', 'negative_marks' => '0.50'],
        ['key' => 2, 'correct_answer' => 'B', 'selected_option' => 'C', 'marks' => '1.00', 'negative_marks' => '0.50'],
        ['key' => 3, 'correct_answer' => 'C', 'selected_option' => 'D', 'marks' => '1.00', 'negative_marks' => '0.50'],
        ['key' => 4, 'correct_answer' => 'D', 'selected_option' => 'A', 'marks' => '1.00', 'negative_marks' => '0.50'],
    ];

    // Disabled: wrong answers deduct 0 -> score = 1.00
    $disabled = $calc->evaluate($items, passMarks: 1, negativeMarkingEnabled: false, scoreFloorZero: true);
    expect($disabled['score'])->toBe('1.00')
        ->and($disabled['percentage'])->toBe('25.00')
        ->and($disabled['passed'])->toBeTrue();

    // Enabled + floored: 1.00 - 1.50 = -0.50 -> floored to 0.00
    $floored = $calc->evaluate($items, passMarks: 1, negativeMarkingEnabled: true, scoreFloorZero: true);
    expect($floored['score'])->toBe('0.00')
        ->and($floored['percentage'])->toBe('0.00')
        ->and($floored['passed'])->toBeFalse();

    // Enabled + unfloored: -0.50 out of 4.00 = -12.50%
    $unfloored = $calc->evaluate($items, passMarks: 0, negativeMarkingEnabled: true, scoreFloorZero: false);
    expect($unfloored['score'])->toBe('-0.50')
        ->and($unfloored['percentage'])->toBe('-12.50')
        ->and($unfloored['passed'])->toBeFalse();
});

test('score calculator rounds percentages half-up to two decimal places', function (): void {
    $calc = new ScoreCalculator;

    // 1 / 3 = 33.3333...% -> 33.33%
    $oneThird = $calc->evaluate([
        ['key' => 1, 'correct_answer' => 'A', 'selected_option' => 'A', 'marks' => '1.00', 'negative_marks' => '0.00'],
        ['key' => 2, 'correct_answer' => 'B', 'selected_option' => 'A', 'marks' => '2.00', 'negative_marks' => '0.00'],
    ], passMarks: 0);
    expect($oneThird['percentage'])->toBe('33.33');

    // 2 / 3 = 66.6666...% -> 66.67%
    $twoThirds = $calc->evaluate([
        ['key' => 1, 'correct_answer' => 'A', 'selected_option' => 'A', 'marks' => '2.00', 'negative_marks' => '0.00'],
        ['key' => 2, 'correct_answer' => 'B', 'selected_option' => 'A', 'marks' => '1.00', 'negative_marks' => '0.00'],
    ], passMarks: 0);
    expect($twoThirds['percentage'])->toBe('66.67');

    // Exact .005 boundary: 1 / 8 = 12.50%, 1 / 2000 = 0.05%, 0.01 / 2.00 = 0.50%, 0.01 / 0.08 -> wait: 1.00 / 8.00 = 12.50%;
    // 1.01 / 200.00 -> 0.505% -> rounds half-up to 0.51%
    $halfUp = $calc->evaluate([
        ['key' => 1, 'correct_answer' => 'A', 'selected_option' => 'A', 'marks' => '1.01', 'negative_marks' => '0.00'],
        ['key' => 2, 'correct_answer' => 'B', 'selected_option' => null, 'marks' => '198.99', 'negative_marks' => '0.00'],
    ], passMarks: 0);
    expect($halfUp['percentage'])->toBe('0.51');
});

test('score calculator rejects invalid inputs and boundary violations', function (): void {
    $calc = new ScoreCalculator;

    expect(fn () => $calc->evaluate([], 0))->toThrow(InvalidArgumentException::class)
        ->and(fn () => $calc->evaluate([
            ['key' => 1, 'correct_answer' => 'A', 'selected_option' => 'A', 'marks' => '0.00', 'negative_marks' => '0.00'],
        ], 0))->toThrow(InvalidArgumentException::class)
        ->and(fn () => $calc->evaluate([
            ['key' => 1, 'correct_answer' => 'A', 'selected_option' => 'Z', 'marks' => '1.00', 'negative_marks' => '0.00'],
        ], 0))->toThrow(InvalidArgumentException::class)
        ->and(fn () => $calc->evaluate([
            ['key' => 1, 'correct_answer' => 'E', 'selected_option' => 'A', 'marks' => '1.00', 'negative_marks' => '0.00'],
        ], 0))->toThrow(InvalidArgumentException::class)
        ->and(fn () => $calc->evaluate([
            ['key' => 1, 'correct_answer' => 'A', 'selected_option' => 'A', 'marks' => '1.00', 'negative_marks' => '1.50'],
        ], 0))->toThrow(InvalidArgumentException::class)
        ->and(fn () => $calc->evaluate([
            ['key' => 1, 'correct_answer' => 'A', 'selected_option' => 'A', 'marks' => '1.00', 'negative_marks' => '0.00'],
        ], 2))->toThrow(InvalidArgumentException::class)
        ->and(fn () => $calc->evaluate([
            ['key' => 1, 'correct_answer' => 'A', 'selected_option' => 'A', 'marks' => '1.00', 'negative_marks' => '0.00'],
        ], -1))->toThrow(InvalidArgumentException::class)
        ->and(fn () => $calc->toCents(INF))->toThrow(InvalidArgumentException::class)
        ->and(fn () => $calc->toCents('abc'))->toThrow(InvalidArgumentException::class);
});
