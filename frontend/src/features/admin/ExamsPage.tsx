import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  BarChart3,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  History,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings2,
} from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import {
  Badge,
  Button,
  Card,
  CardBody,
  Checkbox,
  Dialog,
  DialogContent,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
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
  useToast,
} from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { ApiError } from '@/lib/api/error'
import { queryKeys } from '@/lib/query/keys'
import { formatDateTime } from '@/lib/time/format'
import { useIsCompactViewport } from '@/lib/ui/useIsCompactViewport'
import { adminApi } from './api'
import type { AdminExam, ExamStatus } from './api'

const operationalSchema = z.object({
  available_from: z.string().optional(),
  available_until: z.string().optional(),
  hard_cutoff: z.boolean(),
  max_attempts: z.number().int().min(1, 'Minimum 1 attempt').max(20, 'Maximum 20 attempts'),
})

type OperationalValues = z.infer<typeof operationalSchema>

function examStatusTone(status: ExamStatus): 'success' | 'warning' | 'danger' | 'neutral' | 'accent' {
  if (status === 'published') return 'success'
  if (status === 'draft') return 'warning'
  if (status === 'closed') return 'accent'
  return 'neutral'
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function ExamsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { notify } = useToast()
  const { data: user } = useCurrentUser()
  const timezone = user?.display_timezone ?? 'UTC'
  const isCompact = useIsCompactViewport()

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [settingsExam, setSettingsExam] = useState<AdminExam | null>(null)
  const [historyExamId, setHistoryExamId] = useState<string | null>(null)

  const filters = {
    page,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
  }

  const examsQuery = useQuery({
    queryKey: queryKeys.admin.exams(filters),
    queryFn: ({ signal }) => adminApi.listExams(filters, signal),
  })

  const historyExamQuery = useQuery({
    queryKey: queryKeys.admin.exam(historyExamId ?? ''),
    queryFn: ({ signal }) => adminApi.getExam(historyExamId!, signal),
    enabled: Boolean(historyExamId),
  })

  const settingsForm = useForm<OperationalValues>({
    resolver: zodResolver(operationalSchema),
    defaultValues: {
      available_from: '',
      available_until: '',
      hard_cutoff: false,
      max_attempts: 1,
    },
  })

  const invalidateExams = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'exams'] })
    await queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboard })
  }

  const lifecycleMutation = useMutation({
    mutationFn: async ({ exam, action }: { exam: AdminExam; action: 'publish' | 'close' | 'reopen' | 'archive' }) => {
      if (action === 'publish') return adminApi.publishExam(exam.id)
      if (action === 'close') return adminApi.closeExam(exam.id)
      if (action === 'reopen') return adminApi.reopenExam(exam.id)
      return adminApi.archiveExam(exam.id)
    },
    onSuccess: async (_exam, variables) => {
      await invalidateExams()
      const labels: Record<'publish' | 'close' | 'reopen' | 'archive', string> = {
        publish: 'Examination published',
        close: 'Examination closed',
        reopen: 'Examination reopened',
        archive: 'Examination archived',
      }
      notify({ title: labels[variables.action], tone: 'success' })
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null
      notify({ title: 'Lifecycle update failed', description: apiErr?.message ?? 'Action rejected.', tone: 'danger' })
    },
  })

  const saveOperationalMutation = useMutation({
    mutationFn: async (values: OperationalValues) => {
      if (!settingsExam) throw new Error('No exam selected')
      return adminApi.updateExamOperational(settingsExam.id, {
        available_from: values.available_from ? new Date(values.available_from).toISOString() : null,
        available_until: values.available_until ? new Date(values.available_until).toISOString() : null,
        hard_cutoff: values.hard_cutoff,
        max_attempts: values.max_attempts,
      })
    },
    onSuccess: async () => {
      await invalidateExams()
      notify({ title: 'Operational settings saved', tone: 'success' })
      setSettingsExam(null)
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null
      notify({ title: 'Failed to update settings', description: apiErr?.message ?? 'Check values.', tone: 'danger' })
    },
  })

  const openOperationalModal = (exam: AdminExam) => {
    setSettingsExam(exam)
    settingsForm.reset({
      available_from: toDatetimeLocalValue(exam.available_from),
      available_until: toDatetimeLocalValue(exam.available_until),
      hard_cutoff: exam.hard_cutoff,
      max_attempts: exam.max_attempts,
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Examinations"
        description="Build versioned examinations, manage availability windows, and control publication lifecycles."
        actions={
          <Link to="/admin/exams/new">
            <Button size="sm">
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Examination
            </Button>
          </Link>
        }
      />

      <Card>
        <CardBody>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative md:col-span-2">
              <Search className="h-4 w-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Search examinations by title…"
                className="pl-9"
                aria-label="Search examinations"
              />
            </div>

            <Select
              ariaLabel="Filter examinations by status"
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val)
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'All statuses' },
                { value: 'draft', label: 'Draft' },
                { value: 'published', label: 'Published' },
                { value: 'closed', label: 'Closed' },
                { value: 'archived', label: 'Archived' },
              ]}
            />
          </div>
        </CardBody>
      </Card>

      {examsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : examsQuery.error || !examsQuery.data ? (
        <ErrorState error={examsQuery.error} onRetry={() => void examsQuery.refetch()} />
      ) : examsQuery.data.items.length === 0 ? (
        <EmptyState
          icon={<FileSpreadsheet className="h-5 w-5" />}
          title="No examinations found"
          description="Create an examination using the 5-step Exam Builder to start scheduling assessments."
          action={
            <Link to="/admin/exams/new">
              <Button size="sm">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create Examination
              </Button>
            </Link>
          }
        />
      ) : (
        <Card>
          <CardBody className="p-0">
            {isCompact ? (
              <ul className="divide-y divide-border">
                {examsQuery.data.items.map((exam) => {
                  const version = exam.current_version
                  return (
                    <li key={exam.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-ink">{version?.title ?? exam.slug}</span>
                            {version && (
                              <span className="font-mono text-xs rounded bg-surface-subtle px-1.5 py-0.5 text-ink-muted">
                                v{version.version_number}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-ink-muted mt-0.5 font-mono">
                            {version?.duration_minutes ?? 0}m · {version?.total_marks ?? '0'} pts · {exam.attempts_count ?? 0} attempts
                          </p>
                        </div>
                        <Badge tone={examStatusTone(exam.status)} className="shrink-0">
                          {exam.status}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {exam.status === 'draft' ? (
                          <Button
                            variant="primary"
                            size="sm"
                            loading={lifecycleMutation.isPending}
                            onClick={() => lifecycleMutation.mutate({ exam, action: 'publish' })}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Publish
                          </Button>
                        ) : exam.status !== 'archived' ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => navigate(`/admin/exams/${exam.id}/builder`)}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Builder
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => navigate(`/admin/exams/${exam.id}/analytics`)}
                          >
                            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Analytics
                          </Button>
                        )}
                        <Dropdown>
                          <DropdownTrigger asChild>
                            <Button variant="ghost" size="sm" aria-label={`More actions for ${version?.title ?? exam.slug}`}>
                              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                              Actions
                            </Button>
                          </DropdownTrigger>
                          <DropdownContent>
                            {exam.status !== 'archived' && (
                              <DropdownItem onSelect={() => navigate(`/admin/exams/${exam.id}/builder`)}>
                                <Pencil className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                Open Builder
                              </DropdownItem>
                            )}
                            <DropdownItem onSelect={() => openOperationalModal(exam)}>
                              <Settings2 className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                              Schedule &amp; Rules
                            </DropdownItem>
                            <DropdownItem onSelect={() => setHistoryExamId(exam.id)}>
                              <History className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                              Version History
                            </DropdownItem>
                            <DropdownItem onSelect={() => navigate(`/admin/exams/${exam.id}/analytics`)}>
                              <BarChart3 className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                              Item Analytics
                            </DropdownItem>
                            {exam.status === 'published' && (
                              <>
                                <DropdownSeparator />
                                <DropdownItem onSelect={() => lifecycleMutation.mutate({ exam, action: 'close' })}>
                                  <Lock className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                  Close Examination
                                </DropdownItem>
                              </>
                            )}
                            {exam.status === 'closed' && (
                              <>
                                <DropdownSeparator />
                                <DropdownItem onSelect={() => lifecycleMutation.mutate({ exam, action: 'reopen' })}>
                                  <RotateCcw className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                  Reopen Examination
                                </DropdownItem>
                              </>
                            )}
                            {(exam.status === 'draft' || exam.status === 'closed') && (
                              <DropdownItem
                                danger
                                onSelect={() => lifecycleMutation.mutate({ exam, action: 'archive' })}
                              >
                                <Archive className="h-4 w-4" aria-hidden="true" />
                                Archive
                              </DropdownItem>
                            )}
                          </DropdownContent>
                        </Dropdown>
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <Table className="table-fixed">
                <TableHead>
                  <TableRow>
                    <TableHeaderCell className="w-[34%]">Examination</TableHeaderCell>
                    <TableHeaderCell className="w-[14%]">Status</TableHeaderCell>
                    <TableHeaderCell className="w-[26%]">Timing &amp; Marks</TableHeaderCell>
                    <TableHeaderCell className="w-[9%]">Attempts</TableHeaderCell>
                    <TableHeaderCell className="w-[17%] text-right">Actions</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {examsQuery.data.items.map((exam) => {
                    const version = exam.current_version
                    return (
                      <TableRow key={exam.id}>
                        <TableCell>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium text-ink truncate">{version?.title ?? exam.slug}</span>
                            {version && (
                              <span className="font-mono text-xs rounded bg-surface-subtle px-1.5 py-0.5 text-ink-muted shrink-0">
                                v{version.version_number}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-ink-muted mt-0.5 font-mono truncate">
                            Policy: {version?.result_release_policy ?? 'immediate'} · Max {exam.max_attempts}
                          </p>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            <Badge tone={examStatusTone(exam.status)}>{exam.status}</Badge>
                            <span className="text-xs text-ink-muted truncate max-w-full">
                              {exam.availability_state.replace('_', ' ')}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5 text-xs text-ink font-mono truncate">
                            <Clock className="h-3.5 w-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                            <span>{version?.duration_minutes ?? 0}m</span>
                            <span>·</span>
                            <span className="truncate">
                              {version?.total_marks ?? '0'} pts (pass {version?.pass_marks ?? '0'})
                            </span>
                          </div>
                          {(exam.available_from || exam.available_until) && (
                            <p className="text-xs text-ink-muted mt-0.5 truncate">
                              {exam.available_from ? formatDateTime(exam.available_from, timezone) : 'Open now'} →{' '}
                              {exam.available_until ? formatDateTime(exam.available_until, timezone) : 'No end date'}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums whitespace-nowrap">
                          {exam.attempts_count ?? 0}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            {exam.status === 'draft' ? (
                              <Button
                                variant="primary"
                                size="sm"
                                loading={lifecycleMutation.isPending}
                                onClick={() => lifecycleMutation.mutate({ exam, action: 'publish' })}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Publish
                              </Button>
                            ) : exam.status !== 'archived' ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => navigate(`/admin/exams/${exam.id}/builder`)}
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                Builder
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => navigate(`/admin/exams/${exam.id}/analytics`)}
                              >
                                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                                Analytics
                              </Button>
                            )}
                            <Dropdown>
                              <DropdownTrigger asChild>
                                <Button variant="ghost" size="sm" aria-label={`More actions for ${version?.title ?? exam.slug}`}>
                                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              </DropdownTrigger>
                              <DropdownContent>
                                {exam.status !== 'archived' && (
                                  <DropdownItem onSelect={() => navigate(`/admin/exams/${exam.id}/builder`)}>
                                    <Pencil className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                    Open Builder
                                  </DropdownItem>
                                )}
                                <DropdownItem onSelect={() => openOperationalModal(exam)}>
                                  <Settings2 className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                  Schedule &amp; Rules
                                </DropdownItem>
                                <DropdownItem onSelect={() => setHistoryExamId(exam.id)}>
                                  <History className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                  Version History
                                </DropdownItem>
                                <DropdownItem onSelect={() => navigate(`/admin/exams/${exam.id}/analytics`)}>
                                  <BarChart3 className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                  Item Analytics
                                </DropdownItem>
                                {exam.status === 'published' && (
                                  <>
                                    <DropdownSeparator />
                                    <DropdownItem onSelect={() => lifecycleMutation.mutate({ exam, action: 'close' })}>
                                      <Lock className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                      Close Examination
                                    </DropdownItem>
                                  </>
                                )}
                                {exam.status === 'closed' && (
                                  <>
                                    <DropdownSeparator />
                                    <DropdownItem onSelect={() => lifecycleMutation.mutate({ exam, action: 'reopen' })}>
                                      <RotateCcw className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                      Reopen Examination
                                    </DropdownItem>
                                  </>
                                )}
                                {(exam.status === 'draft' || exam.status === 'closed') && (
                                  <DropdownItem
                                    danger
                                    onSelect={() => lifecycleMutation.mutate({ exam, action: 'archive' })}
                                  >
                                    <Archive className="h-4 w-4" aria-hidden="true" />
                                    Archive
                                  </DropdownItem>
                                )}
                              </DropdownContent>
                            </Dropdown>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
            <div className="p-4 border-t border-border">
              <Pagination
                page={examsQuery.data.pagination.current_page}
                lastPage={examsQuery.data.pagination.last_page}
                total={examsQuery.data.pagination.total}
                onPageChange={setPage}
              />
            </div>
          </CardBody>
        </Card>
      )}

      <Dialog open={Boolean(settingsExam)} onOpenChange={(open) => !open && setSettingsExam(null)}>
        <DialogContent
          title="Operational Settings"
          description="Adjust scheduling window, hard cutoff behavior, and maximum attempts without editing exam questions."
        >
          <form onSubmit={settingsForm.handleSubmit((vals) => saveOperationalMutation.mutate(vals))} className="space-y-4">
            <FormField id="op-from" label="Available From (Optional)">
              <Input id="op-from" type="datetime-local" {...settingsForm.register('available_from')} />
            </FormField>

            <FormField id="op-until" label="Available Until (Optional)">
              <Input id="op-until" type="datetime-local" {...settingsForm.register('available_until')} />
            </FormField>

            <FormField
              id="op-attempts"
              label="Maximum Attempts Per Student"
              required
              error={settingsForm.formState.errors.max_attempts?.message}
            >
              <Input
                id="op-attempts"
                type="number"
                min={1}
                max={20}
                {...settingsForm.register('max_attempts', { valueAsNumber: true })}
              />
            </FormField>

            <Checkbox
              id="op-hard-cutoff"
              checked={settingsForm.watch('hard_cutoff')}
              onCheckedChange={(checked) => settingsForm.setValue('hard_cutoff', checked)}
              label="Enforce hard cutoff at window close (shortens active timers at Available Until)"
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" onClick={() => setSettingsExam(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={saveOperationalMutation.isPending}>
                Save Settings
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(historyExamId)} onOpenChange={(open) => !open && setHistoryExamId(null)}>
        <DialogContent
          title="Examination Version History"
          description="Historical attempts stay pinned to the exact immutable version under which they were started."
          className="max-w-xl"
        >
          {historyExamQuery.isLoading ? (
            <Skeleton className="h-32" />
          ) : historyExamQuery.data?.versions ? (
            <ul className="divide-y divide-border max-h-80 overflow-y-auto">
              {historyExamQuery.data.versions.map((ver) => (
                <li key={ver.id} className="py-3 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-ink">v{ver.version_number}</span>
                      <span className="text-sm font-medium text-ink">{ver.title}</span>
                    </div>
                    <p className="text-xs text-ink-muted">
                      {ver.duration_minutes}m · {ver.total_marks} marks · {ver.questions?.length ?? 0} questions
                    </p>
                  </div>
                  <div className="text-right space-y-1">
                    <Badge tone={ver.status === 'published' ? 'success' : ver.status === 'draft' ? 'warning' : 'neutral'}>
                      {ver.status}
                    </Badge>
                    {ver.published_at && (
                      <p className="text-xs text-ink-subtle font-mono">
                        {formatDateTime(ver.published_at, timezone)}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">No versions available.</p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
