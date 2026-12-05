import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck } from 'lucide-react'
import { Link } from 'react-router'
import {
  Badge,
  Button,
  Card,
  CardBody,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { queryKeys } from '@/lib/query/keys'
import { formatDateTime } from '@/lib/time/format'
import { studentApi } from './api'

export function StudentNotificationsPage() {
  const queryClient = useQueryClient()
  const { data: user } = useCurrentUser()
  const timezone = user?.display_timezone ?? 'Asia/Dhaka'

  const notificationsQuery = useQuery({
    queryKey: queryKeys.student.notifications,
    queryFn: ({ signal }) => studentApi.listNotifications(signal),
  })

  const markReadMutation = useMutation({
    mutationFn: (id: string) => studentApi.markNotificationRead(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.student.notifications })
    },
  })

  const markAllMutation = useMutation({
    mutationFn: studentApi.markAllNotificationsRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.student.notifications })
    },
  })

  const notifications = notificationsQuery.data?.notifications ?? []
  const unreadCount = notificationsQuery.data?.unread_count ?? 0

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title="Notifications"
        description="Updates on released results and examination status changes."
        actions={
          unreadCount > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              loading={markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark all read ({unreadCount})
            </Button>
          ) : undefined
        }
      />

      {notificationsQuery.isLoading ? (
        <Skeleton className="h-48" />
      ) : notificationsQuery.error ? (
        <ErrorState error={notificationsQuery.error} onRetry={() => void notificationsQuery.refetch()} />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" />}
          title="No notifications yet"
          description="You will be notified here when withheld or scheduled examination results are released."
        />
      ) : (
        <Card>
          <CardBody className="divide-y divide-border p-0">
            {notifications.map((item) => (
              <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!item.read_at && <Badge tone="accent">Unread</Badge>}
                    <p className="text-sm font-medium text-ink">{item.title}</p>
                  </div>
                  <p className="text-xs text-ink-muted">{item.message}</p>
                  <p className="text-xs font-mono text-ink-subtle">
                    {formatDateTime(item.created_at, timezone)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.result_id && (
                    <Link to={`/student/results/${item.result_id}`}>
                      <Button size="sm" variant="secondary">
                        View Result
                      </Button>
                    </Link>
                  )}
                  {!item.read_at && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={markReadMutation.isPending}
                      onClick={() => markReadMutation.mutate(item.id)}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      )}
    </div>
  )
}
