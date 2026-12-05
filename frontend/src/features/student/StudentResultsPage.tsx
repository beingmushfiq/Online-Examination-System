import { useQuery } from '@tanstack/react-query'
import { Award, Eye, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import {
  Badge,
  Button,
  Card,
  CardBody,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Pagination,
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
import { formatDateTime, formatPercentage } from '@/lib/time/format'
import { useIsCompactViewport } from '@/lib/ui/useIsCompactViewport'
import { studentApi } from './api'

function visibilityTone(visibility: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (visibility === 'released') return 'success'
  if (visibility === 'withheld') return 'danger'
  if (visibility === 'pending_release') return 'warning'
  return 'neutral'
}

export function StudentResultsPage() {
  const { data: user } = useCurrentUser()
  const timezone = user?.display_timezone ?? 'Asia/Dhaka'
  const isCompact = useIsCompactViewport()

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')

  const filters = {
    page,
    ...(search.trim() ? { search: search.trim() } : {}),
  }

  const resultsQuery = useQuery({
    queryKey: queryKeys.student.results(filters),
    queryFn: ({ signal }) => studentApi.listResults(filters, signal),
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Results & Attempt History"
        description="Review your completed examination attempts, released transcripts, and per-question evaluations."
      />

      <Card>
        <CardBody>
          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search by examination title…"
              className="pl-9"
              aria-label="Search past results"
            />
          </div>
        </CardBody>
      </Card>

      {resultsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : resultsQuery.error || !resultsQuery.data ? (
        <ErrorState error={resultsQuery.error} onRetry={() => void resultsQuery.refetch()} />
      ) : resultsQuery.data.items.length === 0 ? (
        <EmptyState
          icon={<Award className="h-5 w-5" />}
          title="No examination attempts recorded yet"
          description="Submitted examinations will be listed here with released scores and breakdowns."
          action={
            <Link to="/student/exams">
              <Button size="sm">Browse Examinations</Button>
            </Link>
          }
        />
      ) : (
        <Card>
          <CardBody className="p-0">
            {isCompact ? (
              <ul className="divide-y divide-border">
                {resultsQuery.data.items.map((row) => (
                  <li key={row.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-ink truncate">{row.exam_title}</p>
                        <p className="text-xs font-mono text-ink-muted">
                          Attempt #{row.attempt_number ?? 1} · {formatDateTime(row.submitted_at, timezone)}
                        </p>
                      </div>
                      <Badge tone={visibilityTone(row.visibility)} className="shrink-0">
                        {row.visibility.replace('_', ' ')}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {row.score_visible && row.score !== null && row.percentage !== null ? (
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                            {row.score}/{row.total_marks} ({formatPercentage(Number(row.percentage))})
                          </span>
                          <Badge tone={row.passed ? 'success' : 'danger'}>{row.passed ? 'Passed' : 'Failed'}</Badge>
                        </div>
                      ) : (
                        <span className="text-xs text-ink-muted">Score unavailable</span>
                      )}
                      <Link to={`/student/results/${row.id}`}>
                        <Button variant="secondary" size="sm">
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          View
                        </Button>
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Examination</TableHeaderCell>
                    <TableHeaderCell>Attempt</TableHeaderCell>
                    <TableHeaderCell>Score &amp; Outcome</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Submitted</TableHeaderCell>
                    <TableHeaderCell className="text-right">Transcript</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {resultsQuery.data.items.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium text-ink max-w-xs truncate">{row.exam_title}</TableCell>
                      <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                        #{row.attempt_number ?? 1}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {row.score_visible && row.score !== null && row.percentage !== null ? (
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                              {row.score}/{row.total_marks} ({formatPercentage(Number(row.percentage))})
                            </span>
                            <Badge tone={row.passed ? 'success' : 'danger'}>{row.passed ? 'Passed' : 'Failed'}</Badge>
                          </div>
                        ) : (
                          <span className="text-xs text-ink-muted">Score unavailable</span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge tone={visibilityTone(row.visibility)}>{row.visibility.replace('_', ' ')}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                        {formatDateTime(row.submitted_at, timezone)}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <Link to={`/student/results/${row.id}`}>
                          <Button variant="ghost" size="sm">
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            View
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="p-4 border-t border-border">
              <Pagination
                page={resultsQuery.data.pagination.current_page}
                lastPage={resultsQuery.data.pagination.last_page}
                total={resultsQuery.data.pagination.total}
                onPageChange={setPage}
              />
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  )
}
