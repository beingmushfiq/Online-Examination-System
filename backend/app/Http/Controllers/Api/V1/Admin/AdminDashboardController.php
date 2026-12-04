<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\ExamStatus;
use App\Enums\UserRole;
use App\Http\ApiResponse;
use App\Http\Resources\Admin\AdminResultResource;
use App\Models\AuditLog;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\Result;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class AdminDashboardController
{
    public function index(Request $request): JsonResponse
    {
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

        return ApiResponse::success([
            'metrics' => [
                'total_students' => User::query()->where('role', UserRole::Student->value)->count(),
                'published_exams' => Exam::query()->where('status', ExamStatus::Published->value)->count(),
                'total_questions' => Question::query()->count(),
                'total_attempts' => ExamAttempt::query()->count(),
            ],
            'recent_results' => AdminResultResource::collection($recentResults)->resolve($request),
            'recent_activity' => $recentActivity,
        ], 'Admin dashboard metrics retrieved.', request: $request);
    }

    public function auditLogs(Request $request): JsonResponse
    {
        $action = is_string($request->query('action')) ? trim($request->query('action')) : '';
        $outcome = is_string($request->query('outcome')) ? trim($request->query('outcome')) : '';
        $perPage = min(100, max(1, (int) $request->query('per_page', 25)));

        $query = AuditLog::query()->with('actor');

        if ($action !== '') {
            $query->where('action', 'like', "%{$action}%");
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
