import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, CheckCircle2, Clock, Database, RefreshCw, ServerCog, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorState,
  PageHeader,
  Skeleton,
  useToast,
} from '@/components/ui'
import { ApiError } from '@/lib/api/error'
import { queryKeys } from '@/lib/query/keys'
import { adminApi } from './api'
import { useSudoAction } from './useSudoAction'

export function OperationsPage() {
  const queryClient = useQueryClient()
  const { notify } = useToast()
  const { runWithSudo, sudoModal } = useSudoAction()

  const [reconciling, setReconciling] = useState(false)
  const [releasingDue, setReleasingDue] = useState(false)

  const opsQuery = useQuery({
    queryKey: queryKeys.admin.operations,
    queryFn: ({ signal }) => adminApi.getOperations(signal),
  })

  const handleReconcile = async () => {
    setReconciling(true)
    try {
      await runWithSudo(async () => {
        const res = await adminApi.reconcileOverdue()
        await queryClient.invalidateQueries({ queryKey: queryKeys.admin.operations })
        await queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboard })
        notify({
          title: `Reconciled ${res.reconciled_count} overdue attempt(s)`,
          tone: 'success',
        })
      })
    } catch (err: unknown) {
      const apiErr = err instanceof ApiError ? err : null
      notify({ title: 'Reconciliation failed', description: apiErr?.message ?? 'Retry action.', tone: 'danger' })
    } finally {
      setReconciling(false)
    }
  }

  const handleReleaseDue = async () => {
    setReleasingDue(true)
    try {
      await runWithSudo(async () => {
        const res = await adminApi.releaseDueResults()
        await queryClient.invalidateQueries({ queryKey: queryKeys.admin.operations })
        await queryClient.invalidateQueries({ queryKey: ['admin', 'results'] })
        notify({
          title: `Released ${res.released_count} due result(s)`,
          tone: 'success',
        })
      })
    } catch (err: unknown) {
      const apiErr = err instanceof ApiError ? err : null
      notify({ title: 'Release sweep failed', description: apiErr?.message ?? 'Retry action.', tone: 'danger' })
    } finally {
      setReleasingDue(false)
    }
  }

  if (opsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Operations & Settings" description="Loading runtime health and queue status…" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      </div>
    )
  }

  if (opsQuery.error || !opsQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Operations & Settings" description="Runtime diagnostics." />
        <ErrorState error={opsQuery.error} onRetry={() => void opsQuery.refetch()} />
      </div>
    )
  }

  const { health, queues, settings } = opsQuery.data

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations & System Settings"
        description="Monitor database/Redis connectivity, background queues, and run sudo-protected recovery sweeps."
        actions={
          <Button variant="secondary" size="sm" onClick={() => void opsQuery.refetch()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh Telemetry
          </Button>
        }
      />

      <section aria-label="Infrastructure health and queues" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardBody className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Database &amp; Cache</p>
              <Database className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge tone={health.database_ok ? 'success' : 'danger'}>
                MySQL {health.database_ok ? 'Healthy' : 'Error'}
              </Badge>
              <Badge tone={health.redis_ok ? 'success' : 'danger'}>
                Redis {health.redis_ok ? 'Connected' : 'Error'}
              </Badge>
            </div>
            {health.database_latency_ms !== null && (
              <p className="text-xs font-mono text-ink-muted">Ping latency: {health.database_latency_ms} ms</p>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Worker Queues</p>
              <Activity className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
            </div>
            <div className="flex items-baseline gap-4 pt-1">
              <div>
                <p className="font-mono text-2xl font-semibold text-ink tabular-nums">{queues.pending_jobs}</p>
                <p className="text-xs text-ink-muted">Queued jobs</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold text-ink tabular-nums">{queues.failed_jobs}</p>
                <p className="text-xs text-ink-muted">Failed jobs</p>
              </div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Attempt &amp; Release Watch</p>
              <Clock className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
            </div>
            <div className="flex items-baseline gap-4 pt-1">
              <div>
                <p className="font-mono text-2xl font-semibold text-ink tabular-nums">{queues.active_attempts}</p>
                <p className="text-xs text-ink-muted">In progress</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold text-ink tabular-nums">{queues.overdue_attempts}</p>
                <p className="text-xs text-ink-muted">Overdue</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold text-ink tabular-nums">{queues.pending_due_results}</p>
                <p className="text-xs text-ink-muted">Due releases</p>
              </div>
            </div>
          </CardBody>
        </Card>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex items-center gap-2">
            <ServerCog className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <h2 className="text-base font-medium text-ink">Manual Recovery &amp; Release Sweeps</h2>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="rounded-md border border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-ink">Reconcile Overdue Attempts</p>
                <p className="text-xs text-ink-muted">
                  Finalize any active attempt past its server deadline whose delayed worker job was missed ({queues.overdue_attempts}{' '}
                  currently due).
                </p>
              </div>
              <Button size="sm" variant="secondary" loading={reconciling} onClick={() => void handleReconcile()}>
                Run Sweep
              </Button>
            </div>

            <div className="rounded-md border border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-ink">Release Due Closed-Exam Results</p>
                <p className="text-xs text-ink-muted">
                  Publish pending scores for closed examinations using after-close release policy ({queues.pending_due_results}{' '}
                  currently due).
                </p>
              </div>
              <Button size="sm" variant="secondary" loading={releasingDue} onClick={() => void handleReleaseDue()}>
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Release Due
              </Button>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <h2 className="text-base font-medium text-ink">Runtime &amp; Security Policy Summary</h2>
          </CardHeader>
          <CardBody>
            <dl className="divide-y divide-border text-sm">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-ink-muted">Environment</dt>
                <dd className="font-mono text-ink">{settings.app_env}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-ink-muted">Storage / Display Timezone</dt>
                <dd className="font-mono text-ink">
                  {settings.app_timezone} / {settings.default_display_timezone}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-ink-muted">Session Lifetime / Sudo TTL</dt>
                <dd className="font-mono text-ink">
                  {settings.session_lifetime_minutes}m / {settings.sudo_ttl_minutes}m
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-ink-muted">Queue / Cache Backend</dt>
                <dd className="font-mono text-ink">
                  {settings.queue_connection} / {settings.cache_store}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-ink-muted">Mandatory Admin MFA</dt>
                <dd>
                  <Badge tone={settings.admin_mfa_enforced ? 'success' : 'warning'}>
                    {settings.admin_mfa_enforced ? 'Enforced' : 'Optional'}
                  </Badge>
                </dd>
              </div>
            </dl>
          </CardBody>
        </Card>
      </div>

      {sudoModal}
    </div>
  )
}
