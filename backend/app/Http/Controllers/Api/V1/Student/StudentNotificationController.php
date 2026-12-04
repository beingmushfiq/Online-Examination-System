<?php

namespace App\Http\Controllers\Api\V1\Student;

use App\Http\ApiResponse;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;

final class StudentNotificationController
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $student */
        $student = $request->user();

        $notifications = $student->notifications()
            ->orderByDesc('created_at')
            ->limit(30)
            ->get()
            ->map(static function (DatabaseNotification $n): array {
                /** @var array<string, mixed> $data */
                $data = is_array($n->data) ? $n->data : [];

                return [
                    'id' => $n->id,
                    'kind' => is_string($data['kind'] ?? null) ? $data['kind'] : 'notification',
                    'title' => is_string($data['title'] ?? null) ? $data['title'] : 'Notification',
                    'message' => is_string($data['message'] ?? null) ? $data['message'] : '',
                    'result_id' => is_string($data['result_id'] ?? null) ? $data['result_id'] : null,
                    'read_at' => $n->read_at?->toIso8601ZuluString(),
                    'created_at' => $n->created_at?->toIso8601ZuluString(),
                ];
            })
            ->values();

        $unreadCount = $student->unreadNotifications()->count();

        return ApiResponse::success([
            'notifications' => $notifications,
            'unread_count' => $unreadCount,
        ], 'Notifications retrieved.', request: $request);
    }

    public function markRead(Request $request, string $notificationId): JsonResponse
    {
        /** @var User $student */
        $student = $request->user();

        /** @var DatabaseNotification $notification */
        $notification = $student->notifications()->whereKey($notificationId)->firstOrFail();
        if ($notification->read_at === null) {
            $notification->markAsRead();
        }

        return ApiResponse::success([
            'id' => $notification->id,
            'read_at' => $notification->read_at?->toIso8601ZuluString(),
        ], 'Notification marked as read.', request: $request);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        /** @var User $student */
        $student = $request->user();
        $student->unreadNotifications()->update(['read_at' => now('UTC')]);

        return ApiResponse::success(['unread_count' => 0], 'All notifications marked as read.', request: $request);
    }
}
