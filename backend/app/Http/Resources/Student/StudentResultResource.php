<?php

namespace App\Http\Resources\Student;

use App\Domain\Results\ResultVisibilityService;
use App\Models\AttemptQuestion;
use App\Models\Exam;
use App\Models\ExamVersion;
use App\Models\Result;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Result
 */
final class StudentResultResource extends JsonResource
{
    public function __construct(
        Result $resource,
        private readonly bool $includeBreakdown = false,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var Result $result */
        $result = $this->resource;
        /** @var Exam $exam */
        $exam = $result->exam;
        /** @var ExamVersion $version */
        $version = $result->version;
        $attempt = $result->attempt;

        $visibilityService = app(ResultVisibilityService::class);
        $canViewScore = $visibilityService->canViewScore($result, $version);
        $canViewKeys = $visibilityService->canViewAnswerKey($result, $exam, $version);

        $payload = [
            'id' => $result->public_id,
            'attempt_id' => $attempt?->public_id,
            'attempt_number' => $attempt?->attempt_number,
            'attempt_status' => $attempt?->status->value,
            'exam_id' => $exam->public_id,
            'exam_title' => $version->title,
            'visibility' => $result->visibility->value,
            'submitted_at' => $result->submitted_at->toIso8601ZuluString(),
            'released_at' => $result->released_at?->toIso8601ZuluString(),
            'score_visible' => $canViewScore,
            'answer_keys_visible' => $canViewKeys,
            'score' => $canViewScore ? $result->score : null,
            'total_marks' => $canViewScore ? $result->total_marks : null,
            'percentage' => $canViewScore ? $result->percentage : null,
            'passed' => $canViewScore ? $result->passed : null,
            'correct_count' => $canViewScore ? $result->correct_count : null,
            'incorrect_count' => $canViewScore ? $result->incorrect_count : null,
            'unanswered_count' => $canViewScore ? $result->unanswered_count : null,
        ];

        if ($this->includeBreakdown && $canViewScore && $attempt !== null) {
            $questions = [];
            /** @var AttemptQuestion $aq */
            foreach ($attempt->attemptQuestions as $aq) {
                $vq = $aq->versionQuestion;
                $ans = $aq->answer;

                $item = [
                    'position' => $aq->position,
                    'question_text' => $vq->question_text_snapshot,
                    'options' => [
                        'A' => $vq->option_a_snapshot,
                        'B' => $vq->option_b_snapshot,
                        'C' => $vq->option_c_snapshot,
                        'D' => $vq->option_d_snapshot,
                    ],
                    'selected_option' => $ans?->selected_option,
                    'is_correct' => $ans !== null && $ans->is_correct === true,
                    'marks_awarded' => $ans !== null && $ans->marks_awarded !== null ? $ans->marks_awarded : '0.00',
                    'marks' => $vq->marks,
                ];

                if ($canViewKeys) {
                    $item['correct_answer'] = $vq->correct_answer_snapshot;
                    $item['explanation'] = $vq->explanation_snapshot;
                }

                $questions[] = $item;
            }
            $payload['questions'] = $questions;
        }

        return $payload;
    }
}
