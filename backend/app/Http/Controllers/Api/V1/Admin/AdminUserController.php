<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Domain\Accounts\AccountStatusService;
use App\Domain\Accounts\AdminProvisioningService;
use App\Enums\UserRole;
use App\Exceptions\DomainException;
use App\Http\ApiResponse;
use App\Http\Requests\Admin\ActionReasonRequest;
use App\Http\Requests\Admin\CreateAdminRequest;
use App\Http\Resources\Admin\AdminResultResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class AdminUserController
{
    public function __construct(
        private readonly AccountStatusService $accountStatusService,
        private readonly AdminProvisioningService $adminProvisioningService,
    ) {}

    public function students(Request $request): JsonResponse
    {
        $search = is_string($request->query('search')) ? trim($request->query('search')) : '';
        $status = is_string($request->query('status')) ? trim($request->query('status')) : '';
        $perPage = min(50, max(1, (int) $request->query('per_page', 15)));

        $query = User::query()
            ->where('role', UserRole::Student->value)
            ->withCount(['attempts', 'results']);

        if ($search !== '') {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%"));
        }
        if ($status !== '') {
            $query->where('status', $status);
        }

        $paginator = $query->orderByDesc('created_at')->paginate($perPage);

        $students = collect($paginator->items())->map(fn (User $u): array => [
            'id' => $u->public_id,
            'name' => $u->name,
            'email' => $u->email,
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

        $results = $user->results()->with(['attempt', 'exam', 'version'])->orderByDesc('submitted_at')->limit(20)->get();

        return ApiResponse::success([
            'student' => [
                'id' => $user->public_id,
                'name' => $user->name,
                'email' => $user->email,
                'status' => $user->status->value,
                'status_reason' => $user->status_reason,
                'status_changed_at' => $user->status_changed_at?->toIso8601ZuluString(),
                'last_login_at' => $user->last_login_at?->toIso8601ZuluString(),
                'created_at' => $user->created_at->toIso8601ZuluString(),
            ],
            'recent_results' => AdminResultResource::collection($results)->resolve($request),
        ], 'Student profile retrieved.', request: $request);
    }

    public function suspend(ActionReasonRequest $request, User $user): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->accountStatusService->suspend($user, $actor, (string) $request->validated('reason'));

        return ApiResponse::success([
            'student' => ['id' => $updated->public_id, 'status' => $updated->status->value],
        ], 'Student suspended and active sessions/attempts terminated.', request: $request);
    }

    public function reactivate(ActionReasonRequest $request, User $user): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->accountStatusService->reactivate($user, $actor, (string) $request->validated('reason'));

        return ApiResponse::success([
            'student' => ['id' => $updated->public_id, 'status' => $updated->status->value],
        ], 'Student account reactivated.', request: $request);
    }

    public function deactivate(ActionReasonRequest $request, User $user): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->accountStatusService->deactivate($user, $actor, (string) $request->validated('reason'));

        return ApiResponse::success([
            'student' => ['id' => $updated->public_id, 'status' => $updated->status->value],
        ], 'Student account deactivated.', request: $request);
    }

    public function admins(Request $request): JsonResponse
    {
        $admins = User::query()
            ->where('role', UserRole::Admin->value)
            ->orderBy('name')
            ->get()
            ->map(fn (User $u): array => [
                'id' => $u->public_id,
                'name' => $u->name,
                'email' => $u->email,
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
