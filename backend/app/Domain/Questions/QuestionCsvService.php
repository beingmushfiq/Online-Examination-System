<?php

namespace App\Domain\Questions;

use App\Domain\Audit\AuditLogger;
use App\Domain\Support\CsvSanitizer;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\Difficulty;
use App\Enums\QuestionStatus;
use App\Exceptions\DomainException;
use App\Models\Category;
use App\Models\Question;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

final class QuestionCsvService
{
    public const MAX_ROWS = 500;

    /**
     * @var list<string>
     */
    private const REQUIRED_HEADERS = [
        'category',
        'question_text',
        'option_a',
        'option_b',
        'option_c',
        'option_d',
        'correct_answer',
    ];

    public function __construct(
        private readonly CategoryService $categoryService,
        private readonly QuestionService $questionService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Validate a CSV batch and optionally persist all rows atomically inside a transaction.
     *
     * @return array{
     *   dry_run: bool,
     *   total_rows: int,
     *   valid_count: int,
     *   error_count: int,
     *   duplicate_count: int,
     *   imported_count: int,
     *   errors: list<array{row: int, message: string}>,
     *   preview: list<array{row: int, category: string, question_text: string, difficulty: string, status: string}>
     * }
     */
    public function import(string $csvContent, User $actor, bool $dryRun = true): array
    {
        $rows = $this->parseCsv($csvContent);
        if (count($rows) < 2) {
            throw new DomainException(
                'CSV must include a header row and at least one question row.',
                'VALIDATION_FAILED',
                422,
            );
        }

        $rawHeaders = array_map(
            static fn (?string $cell): string => strtolower(trim((string) preg_replace('/^\xEF\xBB\xBF/', '', (string) $cell))),
            $rows[0],
        );

        foreach (self::REQUIRED_HEADERS as $required) {
            if (! in_array($required, $rawHeaders, true)) {
                throw new DomainException(
                    "Missing required CSV column '{$required}'.",
                    'VALIDATION_FAILED',
                    422,
                );
            }
        }

        $dataRows = array_slice($rows, 1);
        if (count($dataRows) > self::MAX_ROWS) {
            throw new DomainException(
                'CSV import cannot exceed '.self::MAX_ROWS.' rows per upload.',
                'VALIDATION_FAILED',
                422,
            );
        }

        $existingTexts = Question::query()
            ->pluck('question_text')
            ->map(static fn (string $text): string => mb_strtolower(trim($text)))
            ->flip()
            ->all();

        $seenInBatch = [];
        $parsedItems = [];
        $errors = [];
        $preview = [];
        $duplicateCount = 0;

        foreach ($dataRows as $offset => $cells) {
            $rowNumber = $offset + 2;
            $nonEmpty = array_filter($cells, static fn (?string $c): bool => trim((string) $c) !== '');
            if ($nonEmpty === []) {
                continue;
            }

            /** @var array<string, string> $assoc */
            $assoc = [];
            foreach ($rawHeaders as $idx => $header) {
                if ($header !== '') {
                    $assoc[$header] = trim((string) ($cells[$idx] ?? ''));
                }
            }

            $categoryName = $assoc['category'] ?? '';
            $questionText = $assoc['question_text'] ?? '';
            $optionA = $assoc['option_a'] ?? '';
            $optionB = $assoc['option_b'] ?? '';
            $optionC = $assoc['option_c'] ?? '';
            $optionD = $assoc['option_d'] ?? '';
            $correctAnswer = strtoupper($assoc['correct_answer'] ?? '');
            $difficultyStr = strtolower($assoc['difficulty'] ?? '') ?: Difficulty::Medium->value;
            $statusStr = strtolower($assoc['status'] ?? '') ?: QuestionStatus::Active->value;
            $explanation = ($assoc['explanation'] ?? '') !== '' ? $assoc['explanation'] : null;

            $rowErrors = [];
            if (mb_strlen($categoryName) < 2) {
                $rowErrors[] = 'Category name is required (min 2 chars).';
            }
            if (mb_strlen($questionText) < 5) {
                $rowErrors[] = 'Question text must be at least 5 characters.';
            }
            if ($optionA === '' || $optionB === '' || $optionC === '' || $optionD === '') {
                $rowErrors[] = 'All four options (A–D) are required.';
            }
            if (! in_array($correctAnswer, ['A', 'B', 'C', 'D'], true)) {
                $rowErrors[] = 'correct_answer must be A, B, C, or D.';
            }
            $difficulty = Difficulty::tryFrom($difficultyStr);
            if ($difficulty === null) {
                $rowErrors[] = "Invalid difficulty '{$difficultyStr}' (use easy, medium, or hard).";
            }
            $status = in_array($statusStr, [QuestionStatus::Draft->value, QuestionStatus::Active->value], true)
                ? QuestionStatus::from($statusStr)
                : null;
            if ($status === null) {
                $rowErrors[] = "Invalid status '{$statusStr}' (use draft or active).";
            }

            $normalizedKey = mb_strtolower($questionText);
            if ($normalizedKey !== '' && (isset($existingTexts[$normalizedKey]) || isset($seenInBatch[$normalizedKey]))) {
                $duplicateCount++;
                $rowErrors[] = 'Duplicate question text matches an existing bank item or earlier CSV row.';
            }

            if ($rowErrors !== []) {
                $errors[] = ['row' => $rowNumber, 'message' => implode(' ', $rowErrors)];

                continue;
            }

            $seenInBatch[$normalizedKey] = true;
            if (count($preview) < 10) {
                $preview[] = [
                    'row' => $rowNumber,
                    'category' => $categoryName,
                    'question_text' => $questionText,
                    'difficulty' => $difficulty->value,
                    'status' => $status->value,
                ];
            }

            $parsedItems[] = [
                'category_name' => $categoryName,
                'question_text' => $questionText,
                'option_a' => $optionA,
                'option_b' => $optionB,
                'option_c' => $optionC,
                'option_d' => $optionD,
                'correct_answer' => $correctAnswer,
                'explanation' => $explanation,
                'difficulty' => $difficulty,
                'status' => $status,
            ];
        }

        $totalRows = count($parsedItems) + count($errors);
        $importedCount = 0;

        if (! $dryRun) {
            if ($errors !== []) {
                throw new DomainException(
                    'CSV contains '.count($errors).' invalid or duplicate row(s). Fix errors in dry run before importing.',
                    'VALIDATION_FAILED',
                    422,
                    ['errors' => $errors],
                );
            }

            if ($parsedItems === []) {
                throw new DomainException('No valid rows found to import.', 'VALIDATION_FAILED', 422);
            }

            DB::transaction(function () use ($parsedItems, $actor, &$importedCount): void {
                /** @var array<string, Category> $categoryCache */
                $categoryCache = Category::query()->get()->keyBy(
                    static fn (Category $cat): string => mb_strtolower(trim($cat->name)),
                )->all();

                foreach ($parsedItems as $item) {
                    $catKey = mb_strtolower(trim($item['category_name']));
                    if (! isset($categoryCache[$catKey])) {
                        $categoryCache[$catKey] = $this->categoryService->create([
                            'name' => $item['category_name'],
                            'description' => 'Imported via Question Bank CSV',
                        ], $actor);
                    }

                    $this->questionService->create([
                        'category_id' => $categoryCache[$catKey]->id,
                        'question_text' => $item['question_text'],
                        'option_a' => $item['option_a'],
                        'option_b' => $item['option_b'],
                        'option_c' => $item['option_c'],
                        'option_d' => $item['option_d'],
                        'correct_answer' => $item['correct_answer'],
                        'explanation' => $item['explanation'],
                        'difficulty' => $item['difficulty'],
                        'status' => $item['status'],
                    ], $actor);
                    $importedCount++;
                }

                $this->auditLogger->record(
                    AuditAction::QuestionCsvImported,
                    AuditOutcome::Success,
                    actor: $actor,
                    targetType: 'question_bank',
                    metadata: ['imported_count' => $importedCount],
                );
            });
        }

        return [
            'dry_run' => $dryRun,
            'total_rows' => $totalRows,
            'valid_count' => count($parsedItems),
            'error_count' => count($errors),
            'duplicate_count' => $duplicateCount,
            'imported_count' => $importedCount,
            'errors' => $errors,
            'preview' => $preview,
        ];
    }

    /**
     * Build RFC 4180 CSV content with OWASP formula neutralization for a collection of questions.
     *
     * @param  Collection<int, Question>  $questions
     */
    public function encodeQuestionsCsv(Collection $questions, User $actor): string
    {
        $lines = [
            CsvSanitizer::encodeRow([
                'id',
                'category',
                'question_text',
                'option_a',
                'option_b',
                'option_c',
                'option_d',
                'correct_answer',
                'difficulty',
                'status',
                'explanation',
            ]),
        ];

        foreach ($questions as $question) {
            $lines[] = CsvSanitizer::encodeRow([
                $question->public_id,
                $question->category->name ?? '',
                $question->question_text,
                $question->option_a,
                $question->option_b,
                $question->option_c,
                $question->option_d,
                $question->correct_answer,
                $question->difficulty->value,
                $question->status->value,
                $question->explanation ?? '',
            ]);
        }

        $this->auditLogger->record(
            AuditAction::QuestionCsvExported,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'question_bank',
            metadata: ['exported_count' => $questions->count()],
        );

        return implode('', $lines);
    }

    /**
     * @return list<list<string|null>>
     */
    private function parseCsv(string $csvContent): array
    {
        $handle = fopen('php://temp', 'r+b');
        if ($handle === false) {
            return [];
        }

        fwrite($handle, $csvContent);
        rewind($handle);

        $rows = [];
        while (($row = fgetcsv($handle)) !== false) {
            $rows[] = $row;
        }
        fclose($handle);

        return $rows;
    }
}
