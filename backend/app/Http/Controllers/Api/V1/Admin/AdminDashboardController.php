<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Domain\Support\SqlLike;
use App\Enums\ExamStatus;
use App\Enums\UserRole;
use App\Http\ApiResponse;
use App\Http\Requests\Admin\FilterAuditLogsRequest;
use App\Http\Resources\Admin\AdminResultResource;
use App\Models\AuditLog;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\Result;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

final class AdminDashboardController
{
    public function index(Request $request): JsonResponse
    {
        Gate::authorize('access-admin-studio');

        $recentResults = Result::query()
            ->with(['attempt', 'user', 'exam', 'version'])
            ->orderByDesc('submitted_at')
            ->limit(6)
            ->get();

        $auditRows = AuditLog::query()
            ->with('actor')
            ->orderByDesc('created_at')
            ->limit(8)
            ->get();

        $recentActivity = [];
        foreach ($auditRows as $log) {
            $recentActivity[] = [
                'id' => $log->public_id,
                'action' => $log->action,
                'outcome' => $log->outcome->value,
                'actor_name' => $log->actor !== null ? $log->actor->name : 'System',
                'target_type' => $log->target_type,
                'target_id' => $log->target_public_id,
                'created_at' => $log->created_at->toIso8601ZuluString(),
            ];
        }

        $participationRows = Exam::query()
            ->with('currentVersion')
            ->withCount('attempts')
            ->where('status', '!=', ExamStatus::Archived->value)
            ->orderByDesc('attempts_count')
            ->limit(6)
            ->get();

        $participation = [];
        foreach ($participationRows as $examRow) {
            $participation[] = [
                'exam_id' => $examRow->public_id,
                'title' => $examRow->currentVersion !== null ? $examRow->currentVersion->title : $examRow->slug,
                'attempts_count' => (int) ($examRow->attempts_count ?? 0),
            ];
        }

        /** @var object{b0: int|string|null, b1: int|string|null, b2: int|string|null, b3: int|string|null, b4: int|string|null}|null $distRow */
        $distRow = DB::table('results')->selectRaw(
            'SUM(CASE WHEN percentage < 20 THEN 1 ELSE 0 END) as b0, '.
            'SUM(CASE WHEN percentage >= 20 AND percentage < 40 THEN 1 ELSE 0 END) as b1, '.
            'SUM(CASE WHEN percentage >= 40 AND percentage < 60 THEN 1 ELSE 0 END) as b2, '.
            'SUM(CASE WHEN percentage >= 60 AND percentage < 80 THEN 1 ELSE 0 END) as b3, '.
            'SUM(CASE WHEN percentage >= 80 THEN 1 ELSE 0 END) as b4'
        )->first();

        $scoreDistribution = [
            ['band' => '0–19%', 'count' => $distRow !== null && $distRow->b0 !== null ? (int) $distRow->b0 : 0],
            ['band' => '20–39%', 'count' => $distRow !== null && $distRow->b1 !== null ? (int) $distRow->b1 : 0],
            ['band' => '40–59%', 'count' => $distRow !== null && $distRow->b2 !== null ? (int) $distRow->b2 : 0],
            ['band' => '60–79%', 'count' => $distRow !== null && $distRow->b3 !== null ? (int) $distRow->b3 : 0],
            ['band' => '80–100%', 'count' => $distRow !== null && $distRow->b4 !== null ? (int) $distRow->b4 : 0],
        ];

        return ApiResponse::success([
            'metrics' => [
                'total_students' => User::query()->where('role', UserRole::Student->value)->count(),
                'published_exams' => Exam::query()->where('status', ExamStatus::Published->value)->count(),
                'total_questions' => Question::query()->count(),
                'total_attempts' => ExamAttempt::query()->count(),
            ],
            'participation' => $participation,
            'score_distribution' => $scoreDistribution,
            'recent_results' => AdminResultResource::collection($recentResults)->resolve($request),
            'recent_activity' => $recentActivity,
        ], 'Admin dashboard metrics retrieved.', request: $request);
    }

    public function auditLogs(FilterAuditLogsRequest $request): JsonResponse
    {
        Gate::authorize('access-admin-studio');

        $action = $request->trimmedString('action');
        $outcome = $request->trimmedString('outcome');
        $perPage = $request->perPage(25, 100);

        $query = AuditLog::query()->with('actor');

        if ($action !== '') {
            $query->whereRaw(SqlLike::expression('action'), [SqlLike::containsPattern($action)]);
        }
        if ($outcome !== '') {
            $query->where('outcome', $outcome);
        }

        $paginator = $query->orderByDesc('created_at')->paginate($perPage);

        $logs = [];
        /** @var AuditLog $log */
        foreach ($paginator->items() as $log) {
            $logs[] = [
                'id' => $log->public_id,
                'action' => $log->action,
                'outcome' => $log->outcome->value,
                'actor_id' => $log->actor?->public_id,
                'actor_name' => $log->actor !== null ? $log->actor->name : 'System',
                'actor_role' => $log->actor_role,
                'target_type' => $log->target_type,
                'target_id' => $log->target_public_id,
                'reason' => $log->reason,
                'request_id' => $log->request_id,
                'ip_prefix' => $log->ip_prefix,
                'metadata' => $log->metadata,
                'created_at' => $log->created_at->toIso8601ZuluString(),
            ];
        }

        return ApiResponse::success(
            ['audit_logs' => $logs],
            'Audit logs retrieved.',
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
}
