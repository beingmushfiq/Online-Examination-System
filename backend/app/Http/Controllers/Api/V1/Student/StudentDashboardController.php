<?php

namespace App\Http\Controllers\Api\V1\Student;

use App\Enums\AttemptStatus;
use App\Enums\ExamStatus;
use App\Enums\ResultVisibility;
use App\Http\ApiResponse;
use App\Http\Resources\Student\StudentExamResource;
use App\Http\Resources\Student\StudentResultResource;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Result;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class StudentDashboardController
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $student */
        $student = $request->user();
        $now = now('UTC');

        $availableExams = Exam::query()
            ->with('currentVersion')
            ->where('status', ExamStatus::Published->value)
            ->whereNotNull('current_version_id')
            ->where(fn ($q) => $q->whereNull('available_from')->orWhere('available_from', '<=', $now))
            ->where(fn ($q) => $q->whereNull('available_until')->orWhere('available_until', '>', $now))
            ->orderBy('available_until')
            ->limit(6)
            ->get();

        $upcomingExams = Exam::query()
            ->with('currentVersion')
            ->where('status', ExamStatus::Published->value)
            ->whereNotNull('current_version_id')
            ->whereNotNull('available_from')
            ->where('available_from', '>', $now)
            ->orderBy('available_from')
            ->limit(4)
            ->get();

        $completedCount = ExamAttempt::query()
            ->where('user_id', $student->id)
            ->whereIn('status', [AttemptStatus::Submitted->value, AttemptStatus::AutoSubmitted->value])
            ->count();

        $inProgressAttempt = ExamAttempt::query()
            ->with(['exam', 'version'])
            ->where('user_id', $student->id)
            ->where('status', AttemptStatus::InProgress->value)
            ->where('expires_at', '>', $now)
            ->first();

        $recentResults = Result::query()
            ->with(['attempt', 'exam', 'version'])
            ->where('user_id', $student->id)
            ->orderByDesc('submitted_at')
            ->limit(5)
            ->get();

        /** @var object{avg_percentage: string|float|null, released_count: int|string, passed_count: int|string|null}|null $releasedStats */
        $releasedStats = DB::table('results')
            ->where('user_id', $student->id)
            ->where('visibility', ResultVisibility::Released->value)
            ->selectRaw('AVG(percentage) as avg_percentage, COUNT(*) as released_count, SUM(CASE WHEN passed = 1 THEN 1 ELSE 0 END) as passed_count')
            ->first();

        return ApiResponse::success([
            'summary' => [
                'available_exams_count' => Exam::query()
                    ->where('status', ExamStatus::Published->value)
                    ->whereNotNull('current_version_id')
                    ->where(fn ($q) => $q->whereNull('available_from')->orWhere('available_from', '<=', $now))
                    ->where(fn ($q) => $q->whereNull('available_until')->orWhere('available_until', '>', $now))
                    ->count(),
                'completed_attempts_count' => $completedCount,
                'average_percentage' => $releasedStats !== null && $releasedStats->avg_percentage !== null
                    ? round((float) $releasedStats->avg_percentage, 2)
                    : null,
                'passed_count' => $releasedStats !== null && $releasedStats->passed_count !== null
                    ? (int) $releasedStats->passed_count
                    : 0,
            ],
            'active_attempt' => $inProgressAttempt ? [
                'id' => $inProgressAttempt->public_id,
                'exam_id' => $inProgressAttempt->exam?->public_id,
                'exam_title' => $inProgressAttempt->version?->title,
                'expires_at' => $inProgressAttempt->expires_at->toIso8601ZuluString(),
            ] : null,
            'available_exams' => StudentExamResource::collection($availableExams)->resolve($request),
            'upcoming_exams' => StudentExamResource::collection($upcomingExams)->resolve($request),
            'recent_results' => StudentResultResource::collection($recentResults)->resolve($request),
        ], 'Student dashboard loaded.', request: $request);
    }
}
