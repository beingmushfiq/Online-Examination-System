<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Domain\Attempts\AttemptFinalizationService;
use App\Domain\Audit\AuditLogger;
use App\Domain\Results\ResultReleaseService;
use App\Enums\AttemptStatus;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\ExamStatus;
use App\Enums\FinalizationReason;
use App\Enums\ResultReleasePolicy;
use App\Enums\ResultVisibility;
use App\Http\ApiResponse;
use App\Models\ExamAttempt;
use App\Models\Result;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Redis;
use Throwable;

final class AdminOperationsController
{
    public function __construct(
        private readonly AttemptFinalizationService $finalizationService,
        private readonly ResultReleaseService $releaseService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(Request $request): JsonResponse
    {
        Gate::authorize('access-admin-studio');

        $now = now('UTC');

        $dbOk = false;
        $dbLatencyMs = null;
        try {
            $start = hrtime(true);
            DB::select('SELECT 1');
            $dbLatencyMs = round((hrtime(true) - $start) / 1_000_000, 2);
            $dbOk = true;
        } catch (Throwable) {
            $dbOk = false;
        }

        $redisOk = false;
        try {
            $pong = Redis::connection()->ping();
            $redisOk = $pong !== false && $pong !== null;
        } catch (Throwable) {
            $redisOk = false;
        }

        $queuedJobsCount = (int) DB::table('jobs')->count();
        $failedJobsCount = (int) DB::table('failed_jobs')->count();
        $activeAttemptsCount = (int) ExamAttempt::query()
            ->where('status', AttemptStatus::InProgress->value)
            ->where('expires_at', '>', $now)
            ->count();
        $overdueAttemptsCount = (int) ExamAttempt::query()
            ->where('status', AttemptStatus::InProgress->value)
            ->where('expires_at', '<=', $now)
            ->count();
        $pendingDueResultsCount = (int) Result::query()
            ->join('exams', 'results.exam_id', '=', 'exams.id')
            ->join('exam_versions', 'results.exam_version_id', '=', 'exam_versions.id')
            ->where('results.visibility', ResultVisibility::PendingRelease->value)
            ->where('exam_versions.result_release_policy', ResultReleasePolicy::AfterExamCloses->value)
            ->where(function ($query) use ($now): void {
                $query->whereIn('exams.status', [ExamStatus::Closed->value, ExamStatus::Archived->value])
                    ->orWhere(function ($sub) use ($now): void {
                        $sub->whereNotNull('exams.available_until')
                            ->where('exams.available_until', '<=', $now);
                    });
            })
            ->count();

        return ApiResponse::success([
            'health' => [
                'database_ok' => $dbOk,
                'database_latency_ms' => $dbLatencyMs,
                'redis_ok' => $redisOk,
            ],
            'queues' => [
                'pending_jobs' => $queuedJobsCount,
                'failed_jobs' => $failedJobsCount,
                'active_attempts' => $activeAttemptsCount,
                'overdue_attempts' => $overdueAttemptsCount,
                'pending_due_results' => $pendingDueResultsCount,
            ],
            'settings' => [
                'app_env' => (string) config('app.env'),
                'app_timezone' => (string) config('app.timezone'),
                'default_display_timezone' => (string) config('oes.display_timezone', 'Asia/Dhaka'),
                'session_lifetime_minutes' => (int) config('session.lifetime', 120),
                'queue_connection' => (string) config('queue.default'),
                'cache_store' => (string) config('cache.default'),
                'admin_mfa_enforced' => (bool) config('oes.admin_mfa_required', false),
                'sudo_ttl_minutes' => (int) config('oes.sudo_ttl_minutes', 15),
            ],
        ], 'Operations overview loaded.', request: $request);
    }

    public function reconcileOverdue(Request $request): JsonResponse
    {
        Gate::authorize('access-admin-studio');

        /** @var User $actor */
        $actor = $request->user();
        $now = now('UTC');

        $overdueIds = ExamAttempt::query()
            ->where('status', AttemptStatus::InProgress->value)
            ->where('expires_at', '<=', $now)
            ->orderBy('expires_at')
            ->limit(250)
            ->pluck('id');

        $reconciled = 0;
        foreach ($overdueIds as $attemptId) {
            $this->finalizationService->finalize((int) $attemptId, FinalizationReason::Reconciliation);
            $reconciled++;
        }

        $this->auditLogger->record(
            AuditAction::OpsReconciledOverdue,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'exam_attempts',
            metadata: ['reconciled_count' => $reconciled],
            request: $request,
        );

        return ApiResponse::success(
            ['reconciled_count' => $reconciled],
            "Reconciled {$reconciled} overdue attempt(s).",
            request: $request,
        );
    }

    public function releaseDueResults(Request $request): JsonResponse
    {
        Gate::authorize('access-admin-studio');

        /** @var User $actor */
        $actor = $request->user();
        $released = $this->releaseService->releaseDueResults();

        $this->auditLogger->record(
            AuditAction::OpsReleasedDueResults,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'results',
            metadata: ['released_count' => $released],
            request: $request,
        );

        return ApiResponse::success(
            ['released_count' => $released],
            "Released {$released} due result(s).",
            request: $request,
        );
    }
}
