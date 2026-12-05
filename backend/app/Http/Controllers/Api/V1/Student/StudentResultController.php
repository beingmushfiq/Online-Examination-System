<?php

namespace App\Http\Controllers\Api\V1\Student;

use App\Domain\Support\SqlLike;
use App\Http\ApiResponse;
use App\Http\Requests\Student\FilterStudentResultsRequest;
use App\Http\Resources\Student\StudentResultResource;
use App\Models\Result;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

final class StudentResultController
{
    public function index(FilterStudentResultsRequest $request): JsonResponse
    {
        /** @var User $student */
        $student = $request->user();
        $search = $request->searchTerm();
        $perPage = $request->perPage(15, 50);

        $query = Result::query()
            ->with(['attempt', 'exam', 'version'])
            ->where('user_id', $student->id);

        if ($search !== '') {
            $pattern = SqlLike::containsPattern($search);
            $query->whereHas('version', fn (Builder $q) => $q->whereRaw(SqlLike::expression('title'), [$pattern]));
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
