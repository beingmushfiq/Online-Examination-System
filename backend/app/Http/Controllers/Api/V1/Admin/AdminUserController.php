<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Domain\Accounts\AccountStatusService;
use App\Domain\Accounts\AdminProvisioningService;
use App\Domain\Accounts\UserAvatarService;
use App\Domain\Audit\AuditLogger;
use App\Domain\Support\SqlLike;
use App\Enums\AttemptStatus;
use App\Enums\AuditAction;
use App\Enums\AuditOutcome;
use App\Enums\UserRole;
use App\Exceptions\DomainException;
use App\Http\ApiResponse;
use App\Http\Requests\Account\UploadAvatarRequest;
use App\Http\Requests\Admin\ActionReasonRequest;
use App\Http\Requests\Admin\AdminUpdateStudentRequest;
use App\Http\Requests\Admin\CreateAdminRequest;
use App\Http\Requests\Admin\FilterStudentsRequest;
use App\Http\Resources\Admin\AdminResultResource;
use App\Models\AuditLog;
use App\Models\ExamAttempt;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

final class AdminUserController
{
    public function __construct(
        private readonly AccountStatusService $accountStatusService,
        private readonly AdminProvisioningService $adminProvisioningService,
        private readonly UserAvatarService $avatarService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function students(FilterStudentsRequest $request): JsonResponse
    {
        Gate::authorize('viewStudents', User::class);

        $search = $request->searchTerm();
        $status = $request->trimmedString('status');
        $perPage = $request->perPage(15, 50);

        $query = User::query()
            ->where('role', UserRole::Student->value)
            ->withCount(['attempts', 'results']);

        if ($search !== '') {
            $pattern = SqlLike::containsPattern($search);
            $query->where(fn (Builder $q) => $q
                ->whereRaw(SqlLike::expression('name'), [$pattern])
                ->orWhereRaw(SqlLike::expression('email'), [$pattern])
                ->orWhereRaw(SqlLike::expression('student_id'), [$pattern]));
        }
        if ($status !== '') {
            $query->where('status', $status);
        }

        $paginator = $query->orderByDesc('created_at')->paginate($perPage);

        $students = collect($paginator->items())->map(fn (User $u): array => [
            'id' => $u->public_id,
            'student_id' => $u->student_id,
            'name' => $u->name,
            'email' => $u->email,
            'phone' => $u->phone,
            'department' => $u->department,
            'batch' => $u->batch,
            'avatar_url' => $u->avatarUrl(),
            'status' => $u->status->value,
            'status_reason' => $u->status_reason,
            'attempts_count' => $u->attempts_count ?? 0,
            'results_count' => $u->results_count ?? 0,
            'last_login_at' => $u->last_login_at?->toIso8601ZuluString(),
            'created_at' => $u->created_at->toIso8601ZuluString(),
        ])->all();

        return ApiResponse::success(
            ['students' => $students],
            'Students retrieved.',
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

    public function showStudent(Request $request, User $user): JsonResponse
    {
        if (! $user->isStudent()) {
            throw new DomainException('Student account not found.', 'NOT_FOUND', 404);
        }

        Gate::authorize('viewStudent', $user);

        $user->load('statusChanger');

        $attemptsCollection = $user->attempts()->with(['exam', 'version'])->orderByDesc('started_at')->get();
        $resultsCollection = $user->results()->with(['attempt', 'exam', 'version'])->orderByDesc('submitted_at')->get();

        $totalAttempts = $attemptsCollection->count();
        $inProgressAttempts = $attemptsCollection->where('status', AttemptStatus::InProgress)->count();
        $submittedAttempts = $attemptsCollection->whereIn('status', [AttemptStatus::Submitted, AttemptStatus::AutoSubmitted])->count();
        $voidedAttempts = $attemptsCollection->where('status', AttemptStatus::Voided)->count();

        $totalResults = $resultsCollection->count();
        $passedCount = $resultsCollection->where('passed', true)->count();
        $failedCount = $totalResults - $passedCount;
        $passRate = $totalResults > 0 ? round(($passedCount / $totalResults) * 100, 2) : null;
        $avgPercentage = $totalResults > 0 ? round((float) $resultsCollection->avg('percentage'), 2) : null;
        $highestPercentage = $totalResults > 0 ? round((float) $resultsCollection->max('percentage'), 2) : null;

        $activeSessionsCount = DB::table((string) config('session.table', 'sessions'))
            ->where('user_id', $user->id)
            ->count();

        $attempts = $attemptsCollection->take(25)->map(static fn (ExamAttempt $a): array => [
            'id' => $a->public_id,
            'attempt_number' => $a->attempt_number,
            'status' => $a->status->value,
            'finalization_reason' => $a->finalization_reason?->value,
            'started_at' => $a->started_at->toIso8601ZuluString(),
            'expires_at' => $a->expires_at->toIso8601ZuluString(),
            'submitted_at' => $a->submitted_at?->toIso8601ZuluString(),
            'void_reason' => $a->void_reason,
            'voided_at' => $a->voided_at?->toIso8601ZuluString(),
            'exam' => $a->exam ? [
                'id' => $a->exam->public_id,
                'slug' => $a->exam->slug,
                'title' => $a->version?->title,
                'version_number' => $a->version?->version_number,
            ] : null,
        ])->values()->all();

        $auditLogs = AuditLog::query()
            ->with('actor')
            ->where(function (Builder $q) use ($user): void {
                $q->where('actor_id', $user->id)
                    ->orWhere(function (Builder $sub) use ($user): void {
                        $sub->where('target_type', 'user')
                            ->where('target_public_id', $user->public_id);
                    });
            })
            ->orderByDesc('created_at')
            ->limit(25)
            ->get()
            ->map(static fn (AuditLog $log): array => [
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
                'created_at' => $log->created_at->toIso8601ZuluString(),
            ])
            ->values()
            ->all();

        return ApiResponse::success([
            'student' => [
                'id' => $user->public_id,
                'student_id' => $user->student_id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'department' => $user->department,
                'batch' => $user->batch,
                'avatar_url' => $user->avatarUrl(),
                'status' => $user->status->value,
                'status_reason' => $user->status_reason,
                'status_changed_at' => $user->status_changed_at?->toIso8601ZuluString(),
                'status_changed_by' => $user->statusChanger ? [
                    'id' => $user->statusChanger->public_id,
                    'name' => $user->statusChanger->name,
                    'email' => $user->statusChanger->email,
                ] : null,
                'email_verified_at' => $user->email_verified_at?->toIso8601ZuluString(),
                'last_login_at' => $user->last_login_at?->toIso8601ZuluString(),
                'created_at' => $user->created_at->toIso8601ZuluString(),
                'active_sessions_count' => $activeSessionsCount,
            ],
            'stats' => [
                'total_attempts' => $totalAttempts,
                'in_progress_attempts' => $inProgressAttempts,
                'submitted_attempts' => $submittedAttempts,
                'voided_attempts' => $voidedAttempts,
                'total_results' => $totalResults,
                'passed_count' => $passedCount,
                'failed_count' => $failedCount,
                'pass_rate' => $passRate,
                'average_percentage' => $avgPercentage,
                'highest_percentage' => $highestPercentage,
            ],
            'attempts' => $attempts,
            'recent_results' => AdminResultResource::collection($resultsCollection->take(25))->resolve($request),
            'audit_logs' => $auditLogs,
        ], 'Student profile retrieved.', request: $request);
    }

    public function updateStudent(AdminUpdateStudentRequest $request, User $user): JsonResponse
    {
        if (! $user->isStudent()) {
            throw new DomainException('Student account not found.', 'NOT_FOUND', 404);
        }

        Gate::authorize('viewStudent', $user);

        /** @var User $actor */
        $actor = $request->user();
        /** @var array{name: string, student_id?: string|null, phone?: string|null, department?: string|null, batch?: string|null} $validated */
        $validated = $request->validated();

        $user->forceFill([
            'name' => $validated['name'],
            'student_id' => $validated['student_id'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'department' => $validated['department'] ?? null,
            'batch' => $validated['batch'] ?? null,
        ])->save();

        $this->auditLogger->record(
            AuditAction::AdminStudentProfileUpdated,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'user',
            targetPublicId: $user->public_id,
            request: $request,
        );

        return $this->showStudent($request, $user->fresh() ?? $user);
    }

    public function uploadStudentAvatar(UploadAvatarRequest $request, User $user): JsonResponse
    {
        if (! $user->isStudent()) {
            throw new DomainException('Student account not found.', 'NOT_FOUND', 404);
        }

        Gate::authorize('viewStudent', $user);

        $file = $request->file('avatar');
        if (! $file instanceof UploadedFile) {
            return ApiResponse::error('No image file uploaded.', 'VALIDATION_ERROR', 422, request: $request);
        }

        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->avatarService->store($user, $file);

        $this->auditLogger->record(
            AuditAction::AccountAvatarUpdated,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'user',
            targetPublicId: $updated->public_id,
            request: $request,
        );

        return $this->showStudent($request, $updated);
    }

    public function deleteStudentAvatar(Request $request, User $user): JsonResponse
    {
        if (! $user->isStudent()) {
            throw new DomainException('Student account not found.', 'NOT_FOUND', 404);
        }

        Gate::authorize('viewStudent', $user);

        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->avatarService->delete($user);

        $this->auditLogger->record(
            AuditAction::AccountAvatarRemoved,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'user',
            targetPublicId: $updated->public_id,
            request: $request,
        );

        return $this->showStudent($request, $updated);
    }

    public function revokeStudentSessions(Request $request, User $user): JsonResponse
    {
        if (! $user->isStudent()) {
            throw new DomainException('Student account not found.', 'NOT_FOUND', 404);
        }

        Gate::authorize('manageStudentStanding', $user);

        /** @var User $actor */
        $actor = $request->user();
        $deletedSessions = DB::table((string) config('session.table', 'sessions'))
            ->where('user_id', $user->id)
            ->delete();
        $user->tokens()->delete();

        $this->auditLogger->record(
            AuditAction::AdminStudentSessionsRevoked,
            AuditOutcome::Success,
            actor: $actor,
            targetType: 'user',
            targetPublicId: $user->public_id,
            metadata: ['revoked_sessions' => $deletedSessions],
            request: $request,
        );

        return ApiResponse::success([
            'revoked_count' => $deletedSessions,
        ], 'Active student sessions revoked.', request: $request);
    }

    public function suspend(ActionReasonRequest $request, User $user): JsonResponse
    {
        if ($user->isStudent()) {
            Gate::authorize('manageStudentStanding', $user);
        }

        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->accountStatusService->suspend($user, $actor, (string) $request->validated('reason'));

        return ApiResponse::success([
            'student' => ['id' => $updated->public_id, 'status' => $updated->status->value],
        ], 'Student suspended and active sessions/attempts terminated.', request: $request);
    }

    public function reactivate(ActionReasonRequest $request, User $user): JsonResponse
    {
        if ($user->isStudent()) {
            Gate::authorize('manageStudentStanding', $user);
        }

        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->accountStatusService->reactivate($user, $actor, (string) $request->validated('reason'));

        return ApiResponse::success([
            'student' => ['id' => $updated->public_id, 'status' => $updated->status->value],
        ], 'Student account reactivated.', request: $request);
    }

    public function deactivate(ActionReasonRequest $request, User $user): JsonResponse
    {
        if ($user->isStudent()) {
            Gate::authorize('manageStudentStanding', $user);
        }

        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->accountStatusService->deactivate($user, $actor, (string) $request->validated('reason'));

        return ApiResponse::success([
            'student' => ['id' => $updated->public_id, 'status' => $updated->status->value],
        ], 'Student account deactivated.', request: $request);
    }

    public function admins(Request $request): JsonResponse
    {
        Gate::authorize('manageAdmins', User::class);

        $admins = User::query()
            ->where('role', UserRole::Admin->value)
            ->orderBy('name')
            ->get()
            ->map(fn (User $u): array => [
                'id' => $u->public_id,
                'name' => $u->name,
                'email' => $u->email,
                'phone' => $u->phone,
                'department' => $u->department,
                'avatar_url' => $u->avatarUrl(),
                'status' => $u->status->value,
                'mfa_enabled' => $u->hasMfaEnabled(),
                'last_login_at' => $u->last_login_at?->toIso8601ZuluString(),
                'created_at' => $u->created_at->toIso8601ZuluString(),
            ])
            ->all();

        return ApiResponse::success(['admins' => $admins], 'Administrators retrieved.', request: $request);
    }

    public function createAdmin(CreateAdminRequest $request): JsonResponse
    {
        Gate::authorize('manageAdmins', User::class);

        /** @var User $actor */
        $actor = $request->user();
        /** @var array{name: string, email: string, password: string} $validated */
        $validated = $request->validated();

        $admin = $this->adminProvisioningService->createAdmin(
            $validated['name'],
            $validated['email'],
            $validated['password'],
            $actor,
        );

        return ApiResponse::success([
            'admin' => [
                'id' => $admin->public_id,
                'name' => $admin->name,
                'email' => $admin->email,
                'role' => $admin->role->value,
                'status' => $admin->status->value,
            ],
        ], 'Administrator provisioned.', 201, request: $request);
    }
}
