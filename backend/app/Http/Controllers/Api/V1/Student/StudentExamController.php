<?php

namespace App\Http\Controllers\Api\V1\Student;

use App\Enums\ExamStatus;
use App\Http\ApiResponse;
use App\Http\Resources\Student\StudentExamResource;
use App\Models\Exam;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

final class StudentExamController
{
    public function index(Request $request): JsonResponse
    {
        $search = is_string($request->query('search')) ? trim($request->query('search')) : '';
        $availability = is_string($request->query('availability')) ? trim($request->query('availability')) : '';
        $perPage = min(50, max(1, (int) $request->query('per_page', 12)));
        $now = now('UTC');

        $query = Exam::query()
            ->with('currentVersion')
            ->where('status', ExamStatus::Published->value)
            ->whereNotNull('current_version_id');

        if ($search !== '') {
            $query->whereHas('currentVersion', function ($q) use ($search): void {
                $q->where('title', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            });
        }

        if ($availability === 'available') {
            $query->where(fn ($q) => $q->whereNull('available_from')->orWhere('available_from', '<=', $now))
                ->where(fn ($q) => $q->whereNull('available_until')->orWhere('available_until', '>', $now));
        } elseif ($availability === 'upcoming') {
            $query->whereNotNull('available_from')->where('available_from', '>', $now);
        } elseif ($availability === 'ended') {
            $query->whereNotNull('available_until')->where('available_until', '<=', $now);
        }

        $paginator = $query->orderByDesc('created_at')->paginate($perPage);

        return ApiResponse::success(
            ['exams' => StudentExamResource::collection($paginator->items())->resolve($request)],
            'Available examinations retrieved.',
            extraMeta: [
                'pagination' => [
                    'current_page' => $paginator->currentPage(),
                    'per_page' => $paginator->perPage(),
                    'total' => $paginator->total(),
                    'last_page' => $paginator->lastPage(),
                ],
            ],
            request: $request,
        );
    }

    public function show(Request $request, Exam $exam): JsonResponse
    {
        Gate::authorize('viewAsStudent', $exam);
        $exam->load('currentVersion');

        return ApiResponse::success(
            ['exam' => (new StudentExamResource($exam))->resolve($request)],
            'Examination details retrieved.',
            request: $request,
        );
    }
}
