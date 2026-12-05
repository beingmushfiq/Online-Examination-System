import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Award, Ban, CheckCircle2, Clock, Download, Eye, MoreHorizontal, Search, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardBody,
  Dialog,
  DialogContent,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownTrigger,
  EmptyState,
  ErrorState,
  FormField,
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  useToast,
} from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { ApiError } from '@/lib/api/error'
import { queryKeys } from '@/lib/query/keys'
import { formatDateTime, formatPercentage } from '@/lib/time/format'
import { useIsCompactViewport } from '@/lib/ui/useIsCompactViewport'
import { adminApi } from './api'
import type { AdminAttemptSummary, AdminResult } from './api'
import { useSudoAction } from './useSudoAction'

function visibilityTone(visibility: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (visibility === 'released') return 'success'
  if (visibility === 'withheld') return 'danger'
  if (visibility === 'pending_release') return 'warning'
  return 'neutral'
}

export function ResultsPage() {
  const queryClient = useQueryClient()
  const { notify } = useToast()
  const { data: user } = useCurrentUser()
  const timezone = user?.display_timezone ?? 'UTC'
  const { runWithSudo, sudoModal } = useSudoAction()

  const [activeTab, setActiveTab] = useState<'results' | 'attempts'>('results')
  const [page, setPage] = useState(1)
  const [attemptsPage, setAttemptsPage] = useState(1)
  const [search, setSearch] = useState('')
  const [examFilter, setExamFilter] = useState('all')
  const isCompact = useIsCompactViewport()
  const [visibilityFilter, setVisibilityFilter] = useState('all')
  const [attemptStatusFilter, setAttemptStatusFilter] = useState('in_progress')

  const [detailResultId, setDetailResultId] = useState<string | null>(null)
  const [visibilityModal, setVisibilityModal] = useState<{
    result: AdminResult
    action: 'release' | 'withhold'
  } | null>(null)
  const [voidTarget, setVoidTarget] = useState<AdminAttemptSummary | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [submittingVoid, setSubmittingVoid] = useState(false)
  const [reason, setReason] = useState('')
  const [submittingVisibility, setSubmittingVisibility] = useState(false)
  const [exportingCsv, setExportingCsv] = useState(false)

  const filters = {
    page,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(examFilter !== 'all' ? { exam_id: examFilter } : {}),
    ...(visibilityFilter !== 'all' ? { visibility: visibilityFilter } : {}),
  }

  const attemptFilters = {
    page: attemptsPage,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(examFilter !== 'all' ? { exam_id: examFilter } : {}),
    ...(attemptStatusFilter !== 'all' ? { status: attemptStatusFilter } : {}),
  }

  const examsQuery = useQuery({
    queryKey: queryKeys.admin.exams({ page: 1 }),
    queryFn: ({ signal }) => adminApi.listExams({ page: 1 }, signal),
  })

  const resultsQuery = useQuery({
    queryKey: queryKeys.admin.results(filters),
    queryFn: ({ signal }) => adminApi.listResults(filters, signal),
  })

  const attemptsQuery = useQuery({
    queryKey: queryKeys.admin.attempts(attemptFilters),
    queryFn: ({ signal }) => adminApi.listAttempts(attemptFilters, signal),
    enabled: activeTab === 'attempts',
  })

  const detailQuery = useQuery({
    queryKey: queryKeys.admin.result(detailResultId ?? ''),
    queryFn: ({ signal }) => adminApi.getResult(detailResultId!, signal),
    enabled: Boolean(detailResultId),
  })

  const handleVisibilitySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!visibilityModal || reason.trim().length < 3) return
    const target = visibilityModal
    const trimmedReason = reason.trim()
    setSubmittingVisibility(true)
    try {
      const completed = await runWithSudo(async () => {
        if (target.action === 'release') {
          await adminApi.releaseResult(target.result.id, trimmedReason)
        } else {
          await adminApi.withholdResult(target.result.id, trimmedReason)
        }
        await queryClient.invalidateQueries({ queryKey: ['admin', 'results'] })
        await queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboard })
        if (detailResultId === target.result.id) {
          await queryClient.invalidateQueries({ queryKey: queryKeys.admin.result(target.result.id) })
        }
        notify({
          title: target.action === 'release' ? 'Result released to student' : 'Result withheld',
          tone: 'success',
        })
        setVisibilityModal(null)
        setReason('')
      })
      if (!completed) {
        // SudoModal is open and will re-run the callback once verified.
      }
    } catch (err: unknown) {
      const apiErr = err instanceof ApiError ? err : null
      notify({
        title: 'Failed to update result visibility',
        description: apiErr?.message ?? 'Check reason and retry.',
        tone: 'danger',
      })
    } finally {
      setSubmittingVisibility(false)
    }
  }

  const handleVoidSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!voidTarget || voidReason.trim().length < 3) return
    const target = voidTarget
    const trimmedReason = voidReason.trim()
    setSubmittingVoid(true)
    try {
      await runWithSudo(async () => {
        await adminApi.voidAttempt(target.id, trimmedReason)
        await queryClient.invalidateQueries({ queryKey: ['admin', 'attempts'] })
        await queryClient.invalidateQueries({ queryKey: queryKeys.admin.operations })
        await queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboard })
        notify({ title: 'Active attempt voided', tone: 'success' })
        setVoidTarget(null)
        setVoidReason('')
      })
    } catch (err: unknown) {
      const apiErr = err instanceof ApiError ? err : null
      notify({
        title: 'Failed to void attempt',
        description: apiErr?.message ?? 'Check status and retry.',
        tone: 'danger',
      })
    } finally {
      setSubmittingVoid(false)
    }
  }

  const handleExportResults = async () => {
    setExportingCsv(true)
    try {
      await adminApi.exportResultsCsv({
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(examFilter !== 'all' ? { exam_id: examFilter } : {}),
        ...(visibilityFilter !== 'all' ? { visibility: visibilityFilter } : {}),
      })
      notify({ title: 'Student results CSV downloaded', tone: 'success' })
    } catch (err: unknown) {
      const apiErr = err instanceof ApiError ? err : null
      notify({ title: 'Export failed', description: apiErr?.message ?? 'Unable to export CSV.', tone: 'danger' })
    } finally {
      setExportingCsv(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Results"
        description="Inspect submitted attempt evaluations, per-question breakdowns, and manage result visibility with sudo protection."
        actions={
          <Button variant="secondary" size="sm" loading={exportingCsv} onClick={() => void handleExportResults()}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </Button>
        }
      />

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v === 'attempts' ? 'attempts' : 'results')}>
        <TabsList>
          <TabsTrigger value="results">Evaluated Results</TabsTrigger>
          <TabsTrigger value="attempts">Examination Attempts</TabsTrigger>
        </TabsList>

        <TabsContent value="results" className="space-y-4">
      <Card>
        <CardBody>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="h-4 w-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                  setAttemptsPage(1)
                }}
                placeholder="Search student name or email…"
                className="pl-9"
                aria-label="Search student results"
              />
            </div>

            <Select
              ariaLabel="Filter by examination"
              value={examFilter}
              onValueChange={(val) => {
                setExamFilter(val)
                setPage(1)
                setAttemptsPage(1)
              }}
              options={[
                { value: 'all', label: 'All examinations' },
                ...(examsQuery.data?.items ?? []).map((ex) => ({
                  value: ex.id,
                  label: ex.current_version?.title ?? ex.slug,
                })),
              ]}
            />

            <Select
              ariaLabel="Filter by visibility"
              value={visibilityFilter}
              onValueChange={(val) => {
                setVisibilityFilter(val)
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'All visibility states' },
                { value: 'released', label: 'Released' },
                { value: 'pending_release', label: 'Pending Release' },
                { value: 'withheld', label: 'Withheld' },
              ]}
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
          title="No examination results found"
          description="Evaluated student submissions appear here automatically once candidates finish attempts."
        />
      ) : (
        <Card>
          <CardBody className="p-0">
            {isCompact ? (
              <ul className="divide-y divide-border">
                {resultsQuery.data.items.map((row) => (
                  <li key={row.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      {row.student ? (
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar name={row.student.name} src={row.student.avatar_url} size="xs" decorative />
                          <div className="min-w-0">
                            <Link
                              to={`/admin/users/students/${row.student.id}`}
                              className="font-medium text-ink hover:text-accent hover:underline block truncate"
                            >
                              {row.student.name}
                            </Link>
                            <p className="text-xs text-ink-muted truncate">{row.exam?.title ?? 'Examination'}</p>
                          </div>
                        </div>
                      ) : (
                        <div className="font-medium text-ink">Student</div>
                      )}
                      <Badge tone={visibilityTone(row.visibility)} className="shrink-0">
                        {row.visibility.replace('_', ' ')}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-ink tabular-nums">
                        {row.score}/{row.total_marks} ({formatPercentage(Number(row.percentage))})
                      </span>
                      <Badge tone={row.passed ? 'success' : 'danger'}>{row.passed ? 'Passed' : 'Failed'}</Badge>
                      <span className="font-mono text-ink-muted">{formatDateTime(row.submitted_at, timezone)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button variant="secondary" size="sm" onClick={() => setDetailResultId(row.id)}>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Inspect
                      </Button>
                      {row.visibility !== 'released' && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setReason('')
                            setVisibilityModal({ result: row, action: 'release' })
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Release
                        </Button>
                      )}
                      {row.visibility !== 'withheld' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-danger hover:text-danger"
                          onClick={() => {
                            setReason('')
                            setVisibilityModal({ result: row, action: 'withhold' })
                          }}
                        >
                          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                          Withhold
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Student</TableHeaderCell>
                    <TableHeaderCell>Examination</TableHeaderCell>
                    <TableHeaderCell>Score &amp; Outcome</TableHeaderCell>
                    <TableHeaderCell>Visibility</TableHeaderCell>
                    <TableHeaderCell>Submitted</TableHeaderCell>
                    <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {resultsQuery.data.items.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="max-w-[240px]">
                        {row.student ? (
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar name={row.student.name} src={row.student.avatar_url} size="xs" decorative />
                            <div className="min-w-0">
                              <Link
                                to={`/admin/users/students/${row.student.id}`}
                                className="font-medium text-ink hover:text-accent hover:underline transition-colors block truncate"
                              >
                                {row.student.name}
                              </Link>
                              <div className="text-xs text-ink-muted truncate">{row.student.email}</div>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="font-medium text-ink">Student</div>
                            <div className="text-xs text-ink-muted">—</div>
                          </>
                        )}
                      </TableCell>
                      <TableCell className="max-w-[220px]">
                        <div className="text-ink truncate">{row.exam?.title ?? 'Examination'}</div>
                        <div className="text-xs text-ink-muted font-mono whitespace-nowrap">
                          Attempt #{row.attempt_number ?? 1} · v{row.exam?.version_number ?? 1}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-ink tabular-nums">
                          {row.score}/{row.total_marks} ({formatPercentage(Number(row.percentage))})
                        </div>
                        <div className="mt-1">
                          <Badge tone={row.passed ? 'success' : 'danger'}>{row.passed ? 'Passed' : 'Failed'}</Badge>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge tone={visibilityTone(row.visibility)}>{row.visibility.replace('_', ' ')}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                        {formatDateTime(row.submitted_at, timezone)}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => setDetailResultId(row.id)}>
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Inspect
                          </Button>
                          {row.visibility !== 'released' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setReason('')
                                setVisibilityModal({ result: row, action: 'release' })
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Release
                            </Button>
                          )}
                          {row.visibility !== 'withheld' && (
                            <Dropdown>
                              <DropdownTrigger asChild>
                                <Button variant="ghost" size="sm" aria-label="More result actions">
                                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              </DropdownTrigger>
                              <DropdownContent>
                                <DropdownItem
                                  danger
                                  onSelect={() => {
                                    setReason('')
                                    setVisibilityModal({ result: row, action: 'withhold' })
                                  }}
                                >
                                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                                  Withhold result
                                </DropdownItem>
                              </DropdownContent>
                            </Dropdown>
                          )}
                        </div>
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
        </TabsContent>

        <TabsContent value="attempts" className="space-y-4">
          <Card>
            <CardBody>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="relative">
                  <Search className="h-4 w-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <Input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value)
                      setAttemptsPage(1)
                    }}
                    placeholder="Search student name or email…"
                    className="pl-9"
                    aria-label="Search attempts by student"
                  />
                </div>

                <Select
                  ariaLabel="Filter attempts by examination"
                  value={examFilter}
                  onValueChange={(val) => {
                    setExamFilter(val)
                    setAttemptsPage(1)
                  }}
                  options={[
                    { value: 'all', label: 'All examinations' },
                    ...(examsQuery.data?.items ?? []).map((ex) => ({
                      value: ex.id,
                      label: ex.current_version?.title ?? ex.slug,
                    })),
                  ]}
                />

                <Select
                  ariaLabel="Filter attempts by status"
                  value={attemptStatusFilter}
                  onValueChange={(val) => {
                    setAttemptStatusFilter(val)
                    setAttemptsPage(1)
                  }}
                  options={[
                    { value: 'in_progress', label: 'In Progress' },
                    { value: 'voided', label: 'Voided' },
                    { value: 'submitted', label: 'Submitted' },
                    { value: 'auto_submitted', label: 'Auto Submitted' },
                    { value: 'all', label: 'All statuses' },
                  ]}
                />
              </div>
            </CardBody>
          </Card>

          {attemptsQuery.isLoading ? (
            <Skeleton className="h-48" />
          ) : attemptsQuery.error || !attemptsQuery.data ? (
            <ErrorState error={attemptsQuery.error} onRetry={() => void attemptsQuery.refetch()} />
          ) : attemptsQuery.data.items.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-5 w-5" />}
              title="No matching attempts"
              description="Active and historical student attempts appear here for governance review."
            />
          ) : (
            <Card>
              <CardBody className="p-0">
                {isCompact ? (
                  <ul className="divide-y divide-border">
                    {attemptsQuery.data.items.map((attempt) => (
                      <li key={attempt.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium text-ink truncate">{attempt.student?.name ?? 'Student'}</p>
                            <p className="text-xs text-ink-muted truncate">{attempt.exam?.title ?? 'Examination'}</p>
                          </div>
                          <Badge
                            tone={
                              attempt.status === 'in_progress'
                                ? 'warning'
                                : attempt.status === 'voided'
                                  ? 'danger'
                                  : 'success'
                            }
                            className="shrink-0"
                          >
                            {attempt.status.replace('_', ' ')}
                          </Badge>
                        </div>
                        <div className="text-xs font-mono text-ink-muted space-y-0.5">
                          <div>Start: {formatDateTime(attempt.started_at, timezone)}</div>
                          <div>Due: {formatDateTime(attempt.expires_at, timezone)}</div>
                        </div>
                        {attempt.status === 'in_progress' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-danger hover:text-danger"
                            onClick={() => {
                              setVoidReason('')
                              setVoidTarget(attempt)
                            }}
                          >
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            Void Attempt
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableHeaderCell>Student</TableHeaderCell>
                        <TableHeaderCell>Examination</TableHeaderCell>
                        <TableHeaderCell>Status</TableHeaderCell>
                        <TableHeaderCell>Started / Deadline</TableHeaderCell>
                        <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {attemptsQuery.data.items.map((attempt) => (
                        <TableRow key={attempt.id}>
                          <TableCell className="max-w-[220px]">
                            <div className="font-medium text-ink truncate">{attempt.student?.name ?? 'Student'}</div>
                            <div className="text-xs text-ink-muted truncate">{attempt.student?.email}</div>
                          </TableCell>
                          <TableCell className="max-w-[220px]">
                            <div className="text-ink truncate">{attempt.exam?.title ?? 'Examination'}</div>
                            <div className="text-xs text-ink-muted font-mono whitespace-nowrap">
                              Attempt #{attempt.attempt_number} · v{attempt.exam?.version_number ?? 1}
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge
                              tone={
                                attempt.status === 'in_progress'
                                  ? 'warning'
                                  : attempt.status === 'voided'
                                    ? 'danger'
                                    : 'success'
                              }
                            >
                              {attempt.status.replace('_', ' ')}
                            </Badge>
                            {attempt.void_reason && (
                              <p className="text-xs text-ink-muted mt-0.5 max-w-[160px] truncate">{attempt.void_reason}</p>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                            <div>Start: {formatDateTime(attempt.started_at, timezone)}</div>
                            <div>Due: {formatDateTime(attempt.expires_at, timezone)}</div>
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            {attempt.status === 'in_progress' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-danger hover:text-danger"
                                onClick={() => {
                                  setVoidReason('')
                                  setVoidTarget(attempt)
                                }}
                              >
                                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                                Void Attempt
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
                <div className="p-4 border-t border-border">
                  <Pagination
                    page={attemptsQuery.data.pagination.current_page}
                    lastPage={attemptsQuery.data.pagination.last_page}
                    total={attemptsQuery.data.pagination.total}
                    onPageChange={setAttemptsPage}
                  />
                </div>
              </CardBody>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(detailResultId)} onOpenChange={(open) => !open && setDetailResultId(null)}>
        <DialogContent
          title="Attempt Evaluation Breakdown"
          description="Immutable question snapshot and grading breakdown preserved at submission time."
          className="max-w-2xl"
        >
          {detailQuery.isLoading ? (
            <Skeleton className="h-48" />
          ) : detailQuery.data ? (
            <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-md bg-surface-subtle p-3 border border-border">
                <div>
                  <p className="text-xs text-ink-muted">Student</p>
                  <p className="text-sm font-medium text-ink">{detailQuery.data.result.student?.name}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">Score</p>
                  <p className="font-mono text-sm font-semibold text-ink">
                    {detailQuery.data.result.score}/{detailQuery.data.result.total_marks}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">Accuracy</p>
                  <p className="font-mono text-sm text-ink">
                    {detailQuery.data.result.correct_count} right / {detailQuery.data.result.incorrect_count} wrong
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">Visibility</p>
                  <Badge tone={visibilityTone(detailQuery.data.result.visibility)}>
                    {detailQuery.data.result.visibility.replace('_', ' ')}
                  </Badge>
                </div>
              </div>

              {detailQuery.data.result.visibility_reason && (
                <p className="text-xs text-ink-muted">
                  Reason logged: <span className="text-ink">{detailQuery.data.result.visibility_reason}</span>
                </p>
              )}

              <ul className="divide-y divide-border">
                {detailQuery.data.breakdown.map((item) => (
                  <li key={item.position} className="py-3 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-ink">
                        <span className="font-mono text-xs text-ink-muted mr-2">Q{item.position}.</span>
                        {item.question_text}
                      </p>
                      <Badge tone={item.is_correct ? 'success' : item.selected_option ? 'danger' : 'neutral'}>
                        {item.marks_awarded} / {item.marks}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-muted font-mono">
                      Selected: {item.selected_option ?? 'Unanswered'} · Correct: {item.correct_answer}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(visibilityModal)} onOpenChange={(open) => !open && setVisibilityModal(null)}>
        <DialogContent
          title={visibilityModal?.action === 'release' ? 'Release Result' : 'Withhold Result'}
          description="Visibility transitions are audited and require elevated sudo confirmation."
        >
          <form onSubmit={(e) => void handleVisibilitySubmit(e)} className="space-y-4">
            <FormField
              id="visibility-reason"
              label="Governance Reason"
              required
              hint="Minimum 3 characters; recorded verbatim in the security audit log."
            >
              <Textarea
                id="visibility-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  visibilityModal?.action === 'release'
                    ? 'e.g., Grade moderation verified and approved.'
                    : 'e.g., Pending academic integrity review.'
                }
              />
            </FormField>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setVisibilityModal(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={visibilityModal?.action === 'withhold' ? 'danger' : 'primary'}
                disabled={reason.trim().length < 3}
                loading={submittingVisibility}
              >
                {visibilityModal?.action === 'release' ? 'Confirm Release' : 'Confirm Withhold'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(voidTarget)} onOpenChange={(open) => !open && setVoidTarget(null)}>
        <DialogContent
          title="Void Active Attempt"
          description="Terminates the student's active attempt without recording a score or consuming retry quota. Requires sudo confirmation."
        >
          <form onSubmit={(e) => void handleVoidSubmit(e)} className="space-y-4">
            <FormField
              id="void-reason"
              label="Audit Reason"
              required
              hint="Minimum 3 characters; recorded verbatim in the security audit log."
            >
              <Textarea
                id="void-reason"
                rows={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g., Session lock recovery approved by proctor."
              />
            </FormField>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setVoidTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="danger"
                disabled={voidReason.trim().length < 3}
                loading={submittingVoid}
              >
                Confirm Void
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {sudoModal}
    </div>
  )
}
