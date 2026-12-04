<?php

namespace App\Http\Controllers\Api\V1\Student;

use App\Http\ApiResponse;
use App\Http\Resources\Student\StudentResultResource;
use App\Models\Result;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

final class StudentResultController
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $student */
        $student = $request->user();
        $search = is_string($request->query('search')) ? trim($request->query('search')) : '';
        $perPage = min(50, max(1, (int) $request->query('per_page', 15)));

        $query = Result::query()
            ->with(['attempt', 'exam', 'version'])
            ->where('user_id', $student->id);

        if ($search !== '') {
            $query->whereHas('version', fn ($q) => $q->where('title', 'like', "%{$search}%"));
        }

        $paginator = $query->orderByDesc('submitted_at')->paginate($perPage);

        return ApiResponse::success(
            ['results' => StudentResultResource::collection($paginator->items())->resolve($request)],
            'Result history retrieved.',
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

    public function show(Request $request, Result $result): JsonResponse
    {
        Gate::authorize('view', $result);
        $result->load(['attempt.attemptQuestions.versionQuestion', 'attempt.attemptQuestions.answer', 'exam', 'version']);

        return ApiResponse::success(
            ['result' => (new StudentResultResource($result, includeBreakdown: true))->resolve($request)],
            'Result retrieved.',
            request: $request,
        );
    }
}
