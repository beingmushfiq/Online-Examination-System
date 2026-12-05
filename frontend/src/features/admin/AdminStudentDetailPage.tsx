import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  ArrowLeft,
  Award,
  Ban,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  LogOut,
  Mail,
  MoreHorizontal,
  Phone,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserMinus,
} from 'lucide-react'
import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useParams } from 'react-router'
import { z } from 'zod'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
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
import type { AdminResult } from './api'
import { useSudoAction } from './useSudoAction'

const adminStudentEditSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  student_id: z.string().trim().max(40, 'Student ID cannot exceed 40 characters').optional(),
  phone: z.string().trim().max(32, 'Phone number cannot exceed 32 characters').optional(),
  department: z.string().trim().max(120, 'Department cannot exceed 120 characters').optional(),
  batch: z.string().trim().max(60, 'Batch cannot exceed 60 characters').optional(),
})

type EditStudentValues = z.infer<typeof adminStudentEditSchema>

function accountStatusTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'active') return 'success'
  if (status === 'suspended') return 'warning'
  if (status === 'deactivated') return 'danger'
  return 'neutral'
}

function visibilityTone(visibility: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (visibility === 'released') return 'success'
  if (visibility === 'withheld') return 'danger'
  return 'warning'
}

function attemptStatusTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'submitted' || status === 'auto_submitted') return 'success'
  if (status === 'in_progress') return 'warning'
  if (status === 'voided') return 'danger'
  return 'neutral'
}

export function AdminStudentDetailPage() {
  const { studentId = '' } = useParams()
  const queryClient = useQueryClient()
  const { notify } = useToast()
  const { data: actor } = useCurrentUser()
  const timezone = actor?.display_timezone ?? 'Asia/Dhaka'
  const { runWithSudo, sudoModal } = useSudoAction()
  const isCompact = useIsCompactViewport()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [standingAction, setStandingAction] = useState<'suspend' | 'reactivate' | 'deactivate' | null>(null)
  const [standingReason, setStandingReason] = useState('')
  const [submittingStanding, setSubmittingStanding] = useState(false)

  const [visibilityModal, setVisibilityModal] = useState<{
    result: AdminResult
    action: 'release' | 'withhold'
  } | null>(null)
  const [visibilityReason, setVisibilityReason] = useState('')
  const [submittingVisibility, setSubmittingVisibility] = useState(false)

  const [voidAttemptId, setVoidAttemptId] = useState<string | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [submittingVoid, setSubmittingVoid] = useState(false)

  const [inspectResultId, setInspectResultId] = useState<string | null>(null)

  const studentQuery = useQuery({
    queryKey: queryKeys.admin.student(studentId),
    queryFn: ({ signal }) => adminApi.getStudent(studentId, signal),
    enabled: Boolean(studentId),
  })

  const resultDetailQuery = useQuery({
    queryKey: queryKeys.admin.result(inspectResultId ?? ''),
    queryFn: ({ signal }) => adminApi.getResult(inspectResultId!, signal),
    enabled: Boolean(inspectResultId),
  })

  const student = studentQuery.data?.student

  const editForm = useForm<EditStudentValues>({
    resolver: zodResolver(adminStudentEditSchema),
    values: {
      name: student?.name ?? '',
      student_id: student?.student_id ?? '',
      phone: student?.phone ?? '',
      department: student?.department ?? '',
      batch: student?.batch ?? '',
    },
  })

  const refreshStudent = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.admin.student(studentId) })
    await queryClient.invalidateQueries({ queryKey: ['admin', 'students'] })
  }

  const updateProfileMutation = useMutation({
    mutationFn: (values: EditStudentValues) =>
      adminApi.updateStudent(studentId, {
        name: values.name,
        student_id: values.student_id?.trim() || null,
        phone: values.phone?.trim() || null,
        department: values.department?.trim() || null,
        batch: values.batch?.trim() || null,
      }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(queryKeys.admin.student(studentId), updated)
      await queryClient.invalidateQueries({ queryKey: ['admin', 'students'] })
      notify({ title: 'Student profile updated', tone: 'success' })
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError && err.kind === 'validation') {
        Object.entries(err.fieldErrors).forEach(([field, msgs]) => {
          if (
            field === 'name' ||
            field === 'student_id' ||
            field === 'phone' ||
            field === 'department' ||
            field === 'batch'
          ) {
            editForm.setError(field, { message: msgs[0] ?? 'Invalid value.' })
          }
        })
      }
      notify({
        title: 'Update failed',
        description: err instanceof ApiError ? err.message : 'Unable to save student details.',
        tone: 'danger',
      })
    },
  })

  const uploadAvatarMutation = useMutation({
    mutationFn: (file: File) => adminApi.uploadStudentAvatar(studentId, file),
    onSuccess: async (updated) => {
      queryClient.setQueryData(queryKeys.admin.student(studentId), updated)
      await queryClient.invalidateQueries({ queryKey: ['admin', 'students'] })
      notify({ title: 'Student photo updated', tone: 'success' })
    },
    onError: (err: unknown) => {
      notify({
        title: 'Photo upload failed',
        description: err instanceof ApiError ? err.message : 'Choose a JPG, PNG, or WebP image under 2 MB.',
        tone: 'danger',
      })
    },
  })

  const deleteAvatarMutation = useMutation({
    mutationFn: () => adminApi.deleteStudentAvatar(studentId),
    onSuccess: async (updated) => {
      queryClient.setQueryData(queryKeys.admin.student(studentId), updated)
      await queryClient.invalidateQueries({ queryKey: ['admin', 'students'] })
      notify({ title: 'Student photo removed', tone: 'info' })
    },
    onError: (err: unknown) => {
      notify({
        title: 'Failed to remove photo',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        tone: 'danger',
      })
    },
  })

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      notify({ title: 'Unsupported format', description: 'Upload JPG, PNG, or WebP.', tone: 'danger' })
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      notify({ title: 'File too large', description: 'Maximum size is 2 MB.', tone: 'danger' })
      return
    }
    uploadAvatarMutation.mutate(file)
  }

  const handleStandingSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!standingAction || standingReason.trim().length < 3) return
    const action = standingAction
    const reasonText = standingReason.trim()
    setSubmittingStanding(true)
    try {
      await runWithSudo(async () => {
        if (action === 'suspend') {
          await adminApi.suspendStudent(studentId, reasonText)
        } else if (action === 'reactivate') {
          await adminApi.reactivateStudent(studentId, reasonText)
        } else {
          await adminApi.deactivateStudent(studentId, reasonText)
        }
        await refreshStudent()
        await queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboard })
        notify({ title: `Student ${action} action completed`, tone: 'success' })
        setStandingAction(null)
        setStandingReason('')
      })
    } catch (err: unknown) {
      notify({
        title: 'Status update failed',
        description: err instanceof ApiError ? err.message : 'Unable to update standing.',
        tone: 'danger',
      })
    } finally {
      setSubmittingStanding(false)
    }
  }

  const handleRevokeSessions = async () => {
    try {
      await runWithSudo(async () => {
        const res = await adminApi.revokeStudentSessions(studentId)
        await refreshStudent()
        notify({
          title: 'Active sessions revoked',
          description: `Terminated ${res.revoked_count} active session(s).`,
          tone: 'success',
        })
      })
    } catch (err: unknown) {
      notify({
        title: 'Session revocation failed',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        tone: 'danger',
      })
    }
  }

  const handleVisibilitySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!visibilityModal || visibilityReason.trim().length < 3) return
    const target = visibilityModal
    const trimmed = visibilityReason.trim()
    setSubmittingVisibility(true)
    try {
      await runWithSudo(async () => {
        if (target.action === 'release') {
          await adminApi.releaseResult(target.result.id, trimmed)
        } else {
          await adminApi.withholdResult(target.result.id, trimmed)
        }
        await refreshStudent()
        await queryClient.invalidateQueries({ queryKey: ['admin', 'results'] })
        notify({
          title: target.action === 'release' ? 'Result released to student' : 'Result withheld',
          tone: 'success',
        })
        setVisibilityModal(null)
        setVisibilityReason('')
      })
    } catch (err: unknown) {
      notify({
        title: 'Failed to update visibility',
        description: err instanceof ApiError ? err.message : 'Please retry.',
        tone: 'danger',
      })
    } finally {
      setSubmittingVisibility(false)
    }
  }

  const handleVoidSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!voidAttemptId || voidReason.trim().length < 3) return
    const targetId = voidAttemptId
    const trimmed = voidReason.trim()
    setSubmittingVoid(true)
    try {
      await runWithSudo(async () => {
        await adminApi.voidAttempt(targetId, trimmed)
        await refreshStudent()
        await queryClient.invalidateQueries({ queryKey: ['admin', 'attempts'] })
        notify({ title: 'Active attempt voided', tone: 'success' })
        setVoidAttemptId(null)
        setVoidReason('')
      })
    } catch (err: unknown) {
      notify({
        title: 'Failed to void attempt',
        description: err instanceof ApiError ? err.message : 'Check attempt state.',
        tone: 'danger',
      })
    } finally {
      setSubmittingVoid(false)
    }
  }

  if (studentQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Student Profile"
          breadcrumbs={[
            { label: 'Admin Studio', to: '/admin' },
            { label: 'Students & Admins', to: '/admin/users' },
            { label: 'Loading…' },
          ]}
        />
        <Skeleton className="h-44" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-64" />
      </div>
    )
  }

  if (studentQuery.error || !studentQuery.data || !student) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Student Profile"
          breadcrumbs={[
            { label: 'Admin Studio', to: '/admin' },
            { label: 'Students & Admins', to: '/admin/users' },
            { label: 'Unavailable' },
          ]}
          actions={
            <Link to="/admin/users">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Students
              </Button>
            </Link>
          }
        />
        <ErrorState error={studentQuery.error} onRetry={() => void studentQuery.refetch()} />
      </div>
    )
  }

  const { stats, attempts, recent_results, audit_logs } = studentQuery.data

  return (
    <div className="space-y-6">
      <PageHeader
        title={student.name}
        description="Complete academic profile, examination history, score telemetry, and governance controls."
        breadcrumbs={[
          { label: 'Admin Studio', to: '/admin' },
          { label: 'Students & Admins', to: '/admin/users' },
          { label: student.name },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/admin/users">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Users
              </Button>
            </Link>
            {student.status === 'active' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setStandingReason('')
                  setStandingAction('suspend')
                }}
              >
                <UserMinus className="h-4 w-4" aria-hidden="true" />
                Suspend
              </Button>
            )}
            {student.status === 'suspended' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setStandingReason('')
                  setStandingAction('reactivate')
                }}
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                Reactivate
              </Button>
            )}
            {student.status !== 'deactivated' && (
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:text-danger"
                onClick={() => {
                  setStandingReason('')
                  setStandingAction('deactivate')
                }}
              >
                Deactivate
              </Button>
            )}
          </div>
        }
      />

      {/* Hero Identity Banner */}
      <Card>
        <CardBody className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
            <div className="flex flex-col items-start sm:items-center gap-2 shrink-0">
              <Avatar name={student.name} src={student.avatar_url} size="xl" />
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  aria-label="Upload student profile photo"
                  onChange={handleFileChange}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={uploadAvatarMutation.isPending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  {student.avatar_url ? 'Change' : 'Upload'}
                </Button>
                {student.avatar_url && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-danger hover:text-danger"
                    aria-label="Remove student photo"
                    loading={deleteAvatarMutation.isPending}
                    onClick={() => deleteAvatarMutation.mutate()}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-ink">{student.name}</h2>
                <Badge tone={accountStatusTone(student.status)}>{student.status}</Badge>
                {student.student_id && (
                  <Badge tone="neutral" className="font-mono">
                    ID {student.student_id}
                  </Badge>
                )}
                {student.batch && <Badge tone="accent">{student.batch}</Badge>}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
                  {student.email}
                </span>
                {student.phone && (
                  <span className="inline-flex items-center gap-1.5 font-mono">
                    <Phone className="h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
                    {student.phone}
                  </span>
                )}
                {student.department && <span>{student.department}</span>}
              </div>

              {student.status_reason && (
                <p className="text-xs text-ink-muted rounded-md bg-surface-subtle border border-border px-2.5 py-1.5 inline-block">
                  <strong>Status note:</strong> {student.status_reason}
                  {student.status_changed_by && ` · by ${student.status_changed_by.name}`}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-3 border-t lg:border-t-0 lg:border-l border-border pt-4 lg:pt-0 lg:pl-6 shrink-0 text-xs">
            <div>
              <p className="text-ink-muted">Last Sign In</p>
              <p className="font-mono font-medium text-ink">
                {student.last_login_at ? formatDateTime(student.last_login_at, timezone) : 'Never'}
              </p>
            </div>
            <div>
              <p className="text-ink-muted">Joined Platform</p>
              <p className="font-mono font-medium text-ink">{formatDateTime(student.created_at, timezone)}</p>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-ink-muted">Active Sessions</p>
                <p className="font-mono font-semibold text-ink">{student.active_sessions_count}</p>
              </div>
              {student.active_sessions_count > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-danger hover:text-danger"
                  onClick={() => void handleRevokeSessions()}
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Revoke All
                </Button>
              )}
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Performance KPIs */}
      <section aria-label="Student examination telemetry" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardBody className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Total Attempts</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">{stats.total_attempts}</p>
              <p className="mt-1 text-xs text-ink-muted">
                {stats.submitted_attempts} submitted · {stats.in_progress_attempts} active
              </p>
            </div>
            <ClipboardList className="h-5 w-5 text-ink-muted" aria-hidden="true" />
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Evaluated Results</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">{stats.total_results}</p>
              <p className="mt-1 text-xs text-ink-muted">
                {stats.passed_count} passed · {stats.failed_count} failed
              </p>
            </div>
            <Award className="h-5 w-5 text-ink-muted" aria-hidden="true" />
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Pass Rate</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
                {stats.pass_rate !== null ? formatPercentage(stats.pass_rate) : '—'}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {stats.voided_attempts} voided attempt{stats.voided_attempts === 1 ? '' : 's'}
              </p>
            </div>
            <CheckCircle2 className="h-5 w-5 text-ink-muted" aria-hidden="true" />
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Average Score</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
                {stats.average_percentage !== null ? formatPercentage(stats.average_percentage) : '—'}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Best: {stats.highest_percentage !== null ? formatPercentage(stats.highest_percentage) : '—'}
              </p>
            </div>
            <Clock className="h-5 w-5 text-ink-muted" aria-hidden="true" />
          </CardBody>
        </Card>
      </section>

      <Tabs defaultValue="results">
        <TabsList>
          <TabsTrigger value="results">Evaluated Results ({recent_results.length})</TabsTrigger>
          <TabsTrigger value="attempts">Attempts ({attempts.length})</TabsTrigger>
          <TabsTrigger value="audit">Security &amp; Audit ({audit_logs.length})</TabsTrigger>
          <TabsTrigger value="edit">Edit Profile</TabsTrigger>
        </TabsList>

        <TabsContent value="results">
          {recent_results.length === 0 ? (
            <EmptyState
              icon={<Award className="h-5 w-5" />}
              title="No evaluated results yet"
              description="Submitted examinations will appear here once finalized."
            />
          ) : (
            <Card>
              <CardBody className="p-0">
                {isCompact ? (
                  <ul className="divide-y divide-border">
                    {recent_results.map((r) => (
                      <li key={r.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-ink truncate">{r.exam?.title ?? 'Examination'}</p>
                            <p className="text-xs font-mono text-ink-muted">
                              Attempt #{r.attempt_number ?? 1} · v{r.exam?.version_number ?? 1}
                            </p>
                          </div>
                          <Badge tone={visibilityTone(r.visibility)} className="shrink-0">
                            {r.visibility.replace('_', ' ')}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-semibold text-ink tabular-nums">
                            {r.score}/{r.total_marks} ({formatPercentage(Number(r.percentage))})
                          </span>
                          <Badge tone={r.passed ? 'success' : 'danger'}>{r.passed ? 'Passed' : 'Failed'}</Badge>
                          <span className="font-mono text-ink-muted">{formatDateTime(r.submitted_at, timezone)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button variant="secondary" size="sm" onClick={() => setInspectResultId(r.id)}>
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Inspect
                          </Button>
                          {r.visibility !== 'released' && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                setVisibilityReason('')
                                setVisibilityModal({ result: r, action: 'release' })
                              }}
                            >
                              Release
                            </Button>
                          )}
                          {r.visibility !== 'withheld' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-danger hover:text-danger"
                              onClick={() => {
                                setVisibilityReason('')
                                setVisibilityModal({ result: r, action: 'withhold' })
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
                        <TableHeaderCell>Examination</TableHeaderCell>
                        <TableHeaderCell>Score</TableHeaderCell>
                        <TableHeaderCell>Visibility</TableHeaderCell>
                        <TableHeaderCell>Submitted</TableHeaderCell>
                        <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {recent_results.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="max-w-xs">
                            <div className="font-medium text-ink truncate">{r.exam?.title ?? 'Examination'}</div>
                            <div className="text-xs font-mono text-ink-muted whitespace-nowrap">
                              Attempt #{r.attempt_number ?? 1} · v{r.exam?.version_number ?? 1}
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div className="font-mono text-xs font-semibold text-ink tabular-nums">
                              {r.score}/{r.total_marks} ({formatPercentage(Number(r.percentage))})
                            </div>
                            <Badge tone={r.passed ? 'success' : 'danger'} className="mt-1">
                              {r.passed ? 'Passed' : 'Failed'}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge tone={visibilityTone(r.visibility)}>{r.visibility.replace('_', ' ')}</Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                            {formatDateTime(r.submitted_at, timezone)}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button variant="ghost" size="sm" onClick={() => setInspectResultId(r.id)}>
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                Inspect
                              </Button>
                              <Dropdown>
                                <DropdownTrigger asChild>
                                  <Button variant="ghost" size="sm" aria-label="More result actions">
                                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                </DropdownTrigger>
                                <DropdownContent>
                                  {r.visibility !== 'released' && (
                                    <DropdownItem
                                      onSelect={() => {
                                        setVisibilityReason('')
                                        setVisibilityModal({ result: r, action: 'release' })
                                      }}
                                    >
                                      <CheckCircle2 className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                      Release result
                                    </DropdownItem>
                                  )}
                                  {r.visibility !== 'withheld' && (
                                    <DropdownItem
                                      danger
                                      onSelect={() => {
                                        setVisibilityReason('')
                                        setVisibilityModal({ result: r, action: 'withhold' })
                                      }}
                                    >
                                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                                      Withhold result
                                    </DropdownItem>
                                  )}
                                </DropdownContent>
                              </Dropdown>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardBody>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="attempts">
          {attempts.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="h-5 w-5" />}
              title="No examination attempts"
              description="Started and historical examination sessions appear here."
            />
          ) : (
            <Card>
              <CardBody className="p-0">
                {isCompact ? (
                  <ul className="divide-y divide-border">
                    {attempts.map((a) => (
                      <li key={a.id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-ink truncate">{a.exam?.title ?? 'Examination'}</p>
                            <p className="text-xs font-mono text-ink-muted">
                              Attempt #{a.attempt_number} · v{a.exam?.version_number ?? 1}
                            </p>
                          </div>
                          <Badge tone={attemptStatusTone(a.status)} className="shrink-0">
                            {a.status.replace('_', ' ')}
                          </Badge>
                        </div>
                        <div className="text-xs font-mono text-ink-muted space-y-0.5">
                          <div>Started: {formatDateTime(a.started_at, timezone)}</div>
                          <div>
                            {a.submitted_at ? 'Submitted' : 'Expires'}:{' '}
                            {formatDateTime(a.submitted_at ?? a.expires_at, timezone)}
                          </div>
                        </div>
                        {a.status === 'in_progress' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-danger hover:text-danger"
                            onClick={() => {
                              setVoidReason('')
                              setVoidAttemptId(a.id)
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
                        <TableHeaderCell>Examination</TableHeaderCell>
                        <TableHeaderCell>Status</TableHeaderCell>
                        <TableHeaderCell>Started</TableHeaderCell>
                        <TableHeaderCell>Deadline / Submitted</TableHeaderCell>
                        <TableHeaderCell className="text-right">Governance</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {attempts.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="max-w-xs">
                            <div className="font-medium text-ink truncate">{a.exam?.title ?? 'Examination'}</div>
                            <div className="text-xs font-mono text-ink-muted whitespace-nowrap">
                              Attempt #{a.attempt_number} · v{a.exam?.version_number ?? 1}
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge tone={attemptStatusTone(a.status)}>{a.status.replace('_', ' ')}</Badge>
                            {a.void_reason && (
                              <p className="text-xs text-ink-muted mt-0.5 max-w-[160px] truncate">{a.void_reason}</p>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                            {formatDateTime(a.started_at, timezone)}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                            {a.submitted_at
                              ? formatDateTime(a.submitted_at, timezone)
                              : formatDateTime(a.expires_at, timezone)}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            {a.status === 'in_progress' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-danger hover:text-danger"
                                onClick={() => {
                                  setVoidReason('')
                                  setVoidAttemptId(a.id)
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
              </CardBody>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="audit">
          {audit_logs.length === 0 ? (
            <EmptyState
              icon={<Activity className="h-5 w-5" />}
              title="No audit activity recorded"
              description="Logins, exam submissions, and administrative actions will appear here."
            />
          ) : (
            <Card>
              <CardBody className="p-0">
                {isCompact ? (
                  <ul className="divide-y divide-border">
                    {audit_logs.map((log) => (
                      <li key={log.id} className="p-4 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-mono text-xs font-medium text-ink break-all">{log.action}</span>
                          <Badge
                            tone={
                              log.outcome === 'success'
                                ? 'success'
                                : log.outcome === 'denied'
                                  ? 'warning'
                                  : 'danger'
                            }
                            className="shrink-0"
                          >
                            {log.outcome}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                          <span>{log.actor_name}</span>
                          <span className="font-mono">{formatDateTime(log.created_at, timezone)}</span>
                        </div>
                        {log.reason && <p className="text-xs text-ink">{log.reason}</p>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableHeaderCell>Event</TableHeaderCell>
                        <TableHeaderCell>Actor</TableHeaderCell>
                        <TableHeaderCell>Outcome</TableHeaderCell>
                        <TableHeaderCell>Network</TableHeaderCell>
                        <TableHeaderCell>Timestamp</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {audit_logs.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="max-w-[240px]">
                            <span className="font-mono text-xs font-medium text-ink break-words">{log.action}</span>
                            {log.reason && <p className="text-xs text-ink-muted mt-0.5 line-clamp-2">{log.reason}</p>}
                          </TableCell>
                          <TableCell className="text-xs text-ink-muted max-w-[160px] truncate">
                            {log.actor_name}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge
                              tone={
                                log.outcome === 'success'
                                  ? 'success'
                                  : log.outcome === 'denied'
                                    ? 'warning'
                                    : 'danger'
                              }
                            >
                              {log.outcome}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                            {log.ip_prefix ?? '—'}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                            {formatDateTime(log.created_at, timezone)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardBody>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="edit">
          <Card>
            <CardHeader>
              <h2 className="text-base font-semibold text-ink">Update Student Identity &amp; Academic Details</h2>
            </CardHeader>
            <CardBody>
              <form
                onSubmit={editForm.handleSubmit((vals) => updateProfileMutation.mutate(vals))}
                className="space-y-4 max-w-xl"
                noValidate
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    id="admin-stu-name"
                    label="Full Name"
                    required
                    error={editForm.formState.errors.name?.message}
                  >
                    <Input id="admin-stu-name" {...editForm.register('name')} />
                  </FormField>
                  <FormField
                    id="admin-stu-id"
                    label="Student ID"
                    error={editForm.formState.errors.student_id?.message}
                  >
                    <Input id="admin-stu-id" placeholder="e.g. 2233081416" {...editForm.register('student_id')} />
                  </FormField>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    id="admin-stu-dept"
                    label="Department"
                    error={editForm.formState.errors.department?.message}
                  >
                    <Input
                      id="admin-stu-dept"
                      placeholder="e.g. Computer Science & Engineering"
                      {...editForm.register('department')}
                    />
                  </FormField>
                  <FormField
                    id="admin-stu-batch"
                    label="Batch / Cohort"
                    error={editForm.formState.errors.batch?.message}
                  >
                    <Input id="admin-stu-batch" placeholder="e.g. CSE-22" {...editForm.register('batch')} />
                  </FormField>
                </div>
                <FormField id="admin-stu-phone" label="Phone Number" error={editForm.formState.errors.phone?.message}>
                  <Input id="admin-stu-phone" placeholder="e.g. +880 1711-000000" {...editForm.register('phone')} />
                </FormField>
                <Button type="submit" loading={updateProfileMutation.isPending}>
                  Save Changes
                </Button>
              </form>
            </CardBody>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Standing Transition Dialog */}
      <Dialog open={standingAction !== null} onOpenChange={(open) => !open && setStandingAction(null)}>
        <DialogContent
          title={
            standingAction === 'suspend'
              ? 'Suspend Student Account'
              : standingAction === 'reactivate'
                ? 'Reactivate Student Account'
                : 'Deactivate Student Account'
          }
          description="This action updates account standing, revokes sessions if suspended/deactivated, and is audit-logged."
        >
          <form onSubmit={(e) => void handleStandingSubmit(e)} className="space-y-4">
            <FormField id="stu-standing-reason" label="Audit Reason" required hint="Minimum 3 characters.">
              <Textarea
                id="stu-standing-reason"
                rows={3}
                value={standingReason}
                onChange={(e) => setStandingReason(e.target.value)}
                placeholder="Document the administrative basis…"
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setStandingAction(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={standingAction === 'reactivate' ? 'primary' : 'danger'}
                disabled={standingReason.trim().length < 3}
                loading={submittingStanding}
              >
                Confirm {standingAction}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Visibility Toggle Dialog */}
      <Dialog open={Boolean(visibilityModal)} onOpenChange={(open) => !open && setVisibilityModal(null)}>
        <DialogContent
          title={visibilityModal?.action === 'release' ? 'Release Result to Student' : 'Withhold Result'}
          description="Sudo verification is required before modifying result visibility."
        >
          <form onSubmit={(e) => void handleVisibilitySubmit(e)} className="space-y-4">
            <FormField id="stu-vis-reason" label="Audit Reason" required hint="Minimum 3 characters.">
              <Textarea
                id="stu-vis-reason"
                rows={3}
                value={visibilityReason}
                onChange={(e) => setVisibilityReason(e.target.value)}
                placeholder="Reason for releasing or withholding this evaluation…"
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setVisibilityModal(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={visibilityModal?.action === 'withhold' ? 'danger' : 'primary'}
                disabled={visibilityReason.trim().length < 3}
                loading={submittingVisibility}
              >
                {visibilityModal?.action === 'release' ? 'Confirm Release' : 'Confirm Withhold'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Void Active Attempt Dialog */}
      <Dialog open={Boolean(voidAttemptId)} onOpenChange={(open) => !open && setVoidAttemptId(null)}>
        <DialogContent
          title="Void Active Attempt"
          description="Terminate this candidate's in-progress attempt without consuming quota or generating a score."
        >
          <form onSubmit={(e) => void handleVoidSubmit(e)} className="space-y-4">
            <FormField id="stu-void-reason" label="Audit Reason" required hint="Minimum 3 characters.">
              <Textarea
                id="stu-void-reason"
                rows={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Document why this attempt is being voided…"
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setVoidAttemptId(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={voidReason.trim().length < 3} loading={submittingVoid}>
                Void Attempt
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Result Question Breakdown Dialog */}
      <Dialog open={Boolean(inspectResultId)} onOpenChange={(open) => !open && setInspectResultId(null)}>
        <DialogContent title="Result Breakdown" description="Submitted answers and marks breakdown." className="max-w-2xl">
          {resultDetailQuery.isLoading ? (
            <Skeleton className="h-44" />
          ) : resultDetailQuery.error ? (
            <ErrorState error={resultDetailQuery.error} onRetry={() => void resultDetailQuery.refetch()} />
          ) : resultDetailQuery.data ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-subtle p-3 border border-border text-sm">
                <span className="font-medium text-ink">
                  {resultDetailQuery.data.result.exam?.title ?? 'Examination'}
                </span>
                <span className="font-mono font-semibold text-ink">
                  {resultDetailQuery.data.result.score}/{resultDetailQuery.data.result.total_marks} (
                  {formatPercentage(Number(resultDetailQuery.data.result.percentage))})
                </span>
              </div>
              <ul className="divide-y divide-border rounded-md border border-border max-h-96 overflow-y-auto">
                {resultDetailQuery.data.breakdown.map((item) => (
                  <li key={item.position} className="p-3 text-xs space-y-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium text-ink">
                        Q{item.position}. {item.question_text}
                      </p>
                      <Badge tone={item.is_correct ? 'success' : item.selected_option ? 'danger' : 'neutral'}>
                        {item.marks_awarded}/{item.marks}
                      </Badge>
                    </div>
                    <p className="font-mono text-ink-muted">
                      Selected: <strong className="text-ink">{item.selected_option ?? 'Unanswered'}</strong> · Key:{' '}
                      <strong className="text-ink">{item.correct_answer}</strong>
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {sudoModal}
    </div>
  )
}
