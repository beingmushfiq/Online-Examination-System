import { useQuery } from '@tanstack/react-query'
import { Layers, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'
import { Badge, Button, Card, CardBody, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { apiGet } from '@/lib/api/client'
import { queryKeys } from '@/lib/query/keys'

export function AdminDashboardPage() {
  const { data: user } = useCurrentUser()

  const statusQuery = useQuery({
    queryKey: queryKeys.admin.status,
    queryFn: async () => {
      const res = await apiGet<{ workspace: string; phase: number }>('/admin/status')
      return res.data
    },
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Studio"
        description="Authenticated administrative workspace protected by backend role authorization, MFA policy, and sudo re-authentication."
      />

      {statusQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : statusQuery.error ? (
        <ErrorState error={statusQuery.error} onRetry={() => void statusQuery.refetch()} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardBody className="space-y-1.5">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">API Authorization</p>
              <div className="flex items-center gap-2 pt-1">
                <Badge tone="success">Verified</Badge>
                <span className="font-mono text-xs text-ink-muted">Phase {statusQuery.data?.phase}</span>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardBody className="space-y-1.5">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Two-Factor Auth</p>
              <div className="pt-1">
                <Badge tone={user?.mfa_enabled ? 'success' : 'warning'}>
                  {user?.mfa_enabled ? 'Enrolled' : 'Not enrolled'}
                </Badge>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardBody className="space-y-1.5">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Sudo Session</p>
              <div className="pt-1">
                <Badge tone={user?.sudo_active ? 'accent' : 'neutral'}>
                  {user?.sudo_active ? 'Elevated (15m)' : 'Standard'}
                </Badge>
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      <EmptyState
        icon={<Layers className="h-5 w-5" />}
        title="Question Bank, Exam Builder & Analytics Arrive in Phase 3"
        description="No fabricated dashboard metrics are displayed. Live database-derived metrics, charts, and management tables will populate here once Phase 2 & Phase 3 are complete."
        action={
          <Link to="/account/security">
            <Button variant="secondary" size="sm">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Manage MFA & sessions
            </Button>
          </Link>
        }
      />
    </div>
  )
}
