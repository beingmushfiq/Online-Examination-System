import { useQuery } from '@tanstack/react-query'
import { Activity, Search } from 'lucide-react'
import { useState } from 'react'
import {
  Badge,
  Card,
  CardBody,
  CopyButton,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { queryKeys } from '@/lib/query/keys'
import { formatDateTime } from '@/lib/time/format'
import { useIsCompactViewport } from '@/lib/ui/useIsCompactViewport'
import { adminApi } from './api'

export function AuditLogsPage() {
  const { data: user } = useCurrentUser()
  const timezone = user?.display_timezone ?? 'UTC'
  const isCompact = useIsCompactViewport()

  const [page, setPage] = useState(1)
  const [actionFilter, setActionFilter] = useState('')
  const [outcomeFilter, setOutcomeFilter] = useState('all')

  const filters = {
    page,
    ...(actionFilter.trim() ? { action: actionFilter.trim() } : {}),
    ...(outcomeFilter !== 'all' ? { outcome: outcomeFilter } : {}),
  }

  const logsQuery = useQuery({
    queryKey: queryKeys.admin.auditLogs(filters),
    queryFn: ({ signal }) => adminApi.listAuditLogs(filters, signal),
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & Audit Log"
        description="Append-only record of authentication, examination lifecycle, grading visibility, and governance events."
      />

      <Card>
        <CardBody>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="relative md:col-span-2">
              <Search className="h-4 w-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <Input
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value)
                  setPage(1)
                }}
                placeholder="Filter by action (e.g., exam.publish, result.release)…"
                className="pl-9"
                aria-label="Filter audit actions"
              />
            </div>

            <Select
              ariaLabel="Filter by outcome"
              value={outcomeFilter}
              onValueChange={(val) => {
                setOutcomeFilter(val)
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'All outcomes' },
                { value: 'success', label: 'Success' },
                { value: 'failure', label: 'Failure' },
                { value: 'denied', label: 'Denied' },
              ]}
            />
          </div>
        </CardBody>
      </Card>

      {logsQuery.isLoading ? (
        <Skeleton className="h-48" />
      ) : logsQuery.error || !logsQuery.data ? (
        <ErrorState error={logsQuery.error} onRetry={() => void logsQuery.refetch()} />
      ) : logsQuery.data.items.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-5 w-5" />}
          title="No audit events match your filters"
          description="Security and domain events appear automatically as actions occur."
        />
      ) : (
        <Card>
          <CardBody className="p-0">
            {isCompact ? (
              <ul className="divide-y divide-border">
                {logsQuery.data.items.map((entry) => (
                  <li key={entry.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-ink break-all">{entry.action}</span>
                      <Badge
                        tone={
                          entry.outcome === 'success'
                            ? 'success'
                            : entry.outcome === 'denied'
                              ? 'warning'
                              : 'danger'
                        }
                        className="shrink-0"
                      >
                        {entry.outcome}
                      </Badge>
                    </div>
                    <div className="text-xs text-ink-muted flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {entry.actor_name}
                        {entry.actor_role ? ` (${entry.actor_role})` : ''}
                      </span>
                      <span className="font-mono">{formatDateTime(entry.created_at, timezone)}</span>
                    </div>
                    {entry.target_type && (
                      <div className="flex items-center gap-2 text-xs font-mono text-ink-muted">
                        <span>
                          {entry.target_type} {entry.target_id ? `(${entry.target_id.slice(0, 8)}…)` : ''}
                        </span>
                        {entry.target_id && <CopyButton value={entry.target_id} label="ID" />}
                      </div>
                    )}
                    {entry.reason && <p className="text-xs text-ink">{entry.reason}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Action</TableHeaderCell>
                    <TableHeaderCell>Actor</TableHeaderCell>
                    <TableHeaderCell>Target &amp; Reason</TableHeaderCell>
                    <TableHeaderCell>Outcome</TableHeaderCell>
                    <TableHeaderCell>Timestamp</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {logsQuery.data.items.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="font-mono text-xs text-ink break-words max-w-[220px]">
                        {entry.action}
                      </TableCell>
                      <TableCell className="max-w-[180px]">
                        <div className="text-sm text-ink truncate">{entry.actor_name}</div>
                        {entry.actor_role && <div className="text-xs text-ink-muted">{entry.actor_role}</div>}
                      </TableCell>
                      <TableCell className="max-w-[240px]">
                        <div className="flex items-center gap-2 text-xs font-mono text-ink-muted">
                          <span className="truncate">
                            {entry.target_type ?? '—'} {entry.target_id ? `(${entry.target_id.slice(0, 8)}…)` : ''}
                          </span>
                          {entry.target_id && <CopyButton value={entry.target_id} label="ID" />}
                        </div>
                        {entry.reason && <p className="text-xs text-ink mt-0.5 line-clamp-2">{entry.reason}</p>}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge
                          tone={
                            entry.outcome === 'success'
                              ? 'success'
                              : entry.outcome === 'denied'
                                ? 'warning'
                                : 'danger'
                          }
                        >
                          {entry.outcome}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                        {formatDateTime(entry.created_at, timezone)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="p-4 border-t border-border">
              <Pagination
                page={logsQuery.data.pagination.current_page}
                lastPage={logsQuery.data.pagination.last_page}
                total={logsQuery.data.pagination.total}
                onPageChange={setPage}
              />
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  )
}
