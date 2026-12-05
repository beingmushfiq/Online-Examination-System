import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, MoreHorizontal, Plus, Search, Shield, UserCheck, UserMinus, Users } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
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
import { formatDateTime } from '@/lib/time/format'
import { useIsCompactViewport } from '@/lib/ui/useIsCompactViewport'
import { adminApi } from './api'
import type { AdminStudentSummary } from './api'
import { useSudoAction } from './useSudoAction'

const createAdminSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name is required'),
    email: z.string().trim().email('Valid email address required'),
    password: z.string().min(12, 'Admin password must be at least 12 characters'),
    password_confirmation: z.string(),
  })
  .refine((v) => v.password === v.password_confirmation, {
    message: 'Passwords do not match',
    path: ['password_confirmation'],
  })

type CreateAdminValues = z.infer<typeof createAdminSchema>

function accountStatusTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'active') return 'success'
  if (status === 'suspended') return 'warning'
  if (status === 'deactivated') return 'danger'
  return 'neutral'
}

export function UsersGovernancePage() {
  const queryClient = useQueryClient()
  const { notify } = useToast()
  const { data: user } = useCurrentUser()
  const timezone = user?.display_timezone ?? 'UTC'
  const { runWithSudo, sudoModal } = useSudoAction()
  const isCompact = useIsCompactViewport()

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [studentAction, setStudentAction] = useState<{
    student: AdminStudentSummary
    action: 'suspend' | 'reactivate' | 'deactivate'
  } | null>(null)
  const [reason, setReason] = useState('')
  const [submittingAction, setSubmittingAction] = useState(false)

  const [adminModalOpen, setAdminModalOpen] = useState(false)

  const studentFilters = {
    page,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
  }

  const studentsQuery = useQuery({
    queryKey: queryKeys.admin.students(studentFilters),
    queryFn: ({ signal }) => adminApi.listStudents(studentFilters, signal),
  })

  const adminsQuery = useQuery({
    queryKey: queryKeys.admin.admins,
    queryFn: ({ signal }) => adminApi.listAdmins(signal),
  })

  const adminForm = useForm<CreateAdminValues>({
    resolver: zodResolver(createAdminSchema),
    defaultValues: { name: '', email: '', password: '', password_confirmation: '' },
  })

  const handleStudentGovernance = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!studentAction || reason.trim().length < 3) return
    const current = studentAction
    const trimmedReason = reason.trim()
    setSubmittingAction(true)
    try {
      await runWithSudo(async () => {
        if (current.action === 'suspend') {
          await adminApi.suspendStudent(current.student.id, trimmedReason)
        } else if (current.action === 'reactivate') {
          await adminApi.reactivateStudent(current.student.id, trimmedReason)
        } else {
          await adminApi.deactivateStudent(current.student.id, trimmedReason)
        }
        await queryClient.invalidateQueries({ queryKey: ['admin', 'students'] })
        notify({ title: `Student ${current.action}d`, tone: 'success' })
        setStudentAction(null)
        setReason('')
      })
    } catch (err: unknown) {
      const apiErr = err instanceof ApiError ? err : null
      notify({ title: 'Governance update failed', description: apiErr?.message ?? 'Retry action.', tone: 'danger' })
    } finally {
      setSubmittingAction(false)
    }
  }

  const handleCreateAdmin = async (values: CreateAdminValues) => {
    try {
      await runWithSudo(async () => {
        await adminApi.createAdmin(values)
        await queryClient.invalidateQueries({ queryKey: queryKeys.admin.admins })
        notify({ title: 'Administrator provisioned', tone: 'success' })
        adminForm.reset()
        setAdminModalOpen(false)
      })
    } catch (err: unknown) {
      const apiErr = err instanceof ApiError ? err : null
      if (apiErr?.fieldErrors?.email?.[0]) {
        adminForm.setError('email', { message: apiErr.fieldErrors.email[0] })
      }
      notify({ title: 'Unable to create admin', description: apiErr?.message ?? 'Check fields.', tone: 'danger' })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Students & Administrators"
        description="Govern candidate account standing and provision new administrative accounts with elevated sudo verification."
      />

      <Tabs defaultValue="students">
        <TabsList>
          <TabsTrigger value="students">Student Directory</TabsTrigger>
          <TabsTrigger value="admins">Administrators</TabsTrigger>
        </TabsList>

        <TabsContent value="students" className="space-y-4">
          <Card>
            <CardBody>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="relative md:col-span-2">
                  <Search className="h-4 w-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <Input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value)
                      setPage(1)
                    }}
                    placeholder="Search students by name or email…"
                    className="pl-9"
                    aria-label="Search students"
                  />
                </div>
                <Select
                  ariaLabel="Filter students by status"
                  value={statusFilter}
                  onValueChange={(val) => {
                    setStatusFilter(val)
                    setPage(1)
                  }}
                  options={[
                    { value: 'all', label: 'All statuses' },
                    { value: 'active', label: 'Active' },
                    { value: 'suspended', label: 'Suspended' },
                    { value: 'deactivated', label: 'Deactivated' },
                  ]}
                />
              </div>
            </CardBody>
          </Card>

          {studentsQuery.isLoading ? (
            <Skeleton className="h-48" />
          ) : studentsQuery.error || !studentsQuery.data ? (
            <ErrorState error={studentsQuery.error} onRetry={() => void studentsQuery.refetch()} />
          ) : studentsQuery.data.items.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No students match your filters"
              description="Registered students appear here as accounts are created."
            />
          ) : (
            <Card>
              <CardBody className="p-0">
                {isCompact ? (
                  <ul className="divide-y divide-border">
                    {studentsQuery.data.items.map((student) => (
                      <li key={student.id} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar name={student.name} src={student.avatar_url} size="sm" decorative />
                            <div className="min-w-0">
                              <Link
                                to={`/admin/users/students/${student.id}`}
                                className="font-medium text-ink hover:text-accent hover:underline block truncate"
                              >
                                {student.name}
                              </Link>
                              <p className="text-xs text-ink-muted truncate">{student.email}</p>
                              <p className="text-xs text-ink-muted font-mono mt-0.5 truncate">
                                {[student.student_id ? `ID ${student.student_id}` : null, student.batch]
                                  .filter(Boolean)
                                  .join(' · ') || 'No academic ID'}
                              </p>
                            </div>
                          </div>
                          <Badge tone={accountStatusTone(student.status)} className="shrink-0">
                            {student.status}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-ink-muted">
                          <span className="font-mono tabular-nums">
                            {student.attempts_count} attempts · {student.results_count} results
                          </span>
                          <span className="font-mono">
                            Last: {student.last_login_at ? formatDateTime(student.last_login_at, timezone) : 'Never'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Link to={`/admin/users/students/${student.id}`}>
                            <Button variant="secondary" size="sm">
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              Overview
                            </Button>
                          </Link>
                          {student.status !== 'deactivated' && (
                            <Dropdown>
                              <DropdownTrigger asChild>
                                <Button variant="ghost" size="sm" aria-label={`Actions for ${student.name}`}>
                                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                                  Actions
                                </Button>
                              </DropdownTrigger>
                              <DropdownContent>
                                {student.status === 'active' && (
                                  <DropdownItem
                                    onSelect={() => {
                                      setReason('')
                                      setStudentAction({ student, action: 'suspend' })
                                    }}
                                  >
                                    <UserMinus className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                    Suspend account
                                  </DropdownItem>
                                )}
                                {student.status === 'suspended' && (
                                  <DropdownItem
                                    onSelect={() => {
                                      setReason('')
                                      setStudentAction({ student, action: 'reactivate' })
                                    }}
                                  >
                                    <UserCheck className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                    Reactivate account
                                  </DropdownItem>
                                )}
                                <DropdownItem
                                  danger
                                  onSelect={() => {
                                    setReason('')
                                    setStudentAction({ student, action: 'deactivate' })
                                  }}
                                >
                                  Deactivate account
                                </DropdownItem>
                              </DropdownContent>
                            </Dropdown>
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
                        <TableHeaderCell>Status</TableHeaderCell>
                        <TableHeaderCell>Activity</TableHeaderCell>
                        <TableHeaderCell>Last Login</TableHeaderCell>
                        <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {studentsQuery.data.items.map((student) => (
                        <TableRow key={student.id}>
                          <TableCell className="max-w-sm">
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar name={student.name} src={student.avatar_url} size="sm" decorative />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-medium text-ink">
                                  <Link
                                    to={`/admin/users/students/${student.id}`}
                                    className="hover:text-accent hover:underline transition-colors truncate"
                                  >
                                    {student.name}
                                  </Link>
                                  {student.student_id && (
                                    <span className="font-mono text-xs text-ink-muted whitespace-nowrap">
                                      ID {student.student_id}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-ink-muted truncate">
                                  {student.email}
                                  {student.batch ? ` · ${student.batch}` : ''}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge tone={accountStatusTone(student.status)}>{student.status}</Badge>
                            {student.status_reason && (
                              <p className="text-xs text-ink-muted mt-0.5 max-w-[180px] truncate">
                                {student.status_reason}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums whitespace-nowrap">
                            <div>{student.attempts_count} attempts</div>
                            <div className="text-ink-muted">{student.results_count} results</div>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                            {student.last_login_at ? formatDateTime(student.last_login_at, timezone) : 'Never'}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <Link to={`/admin/users/students/${student.id}`}>
                                <Button variant="ghost" size="sm">
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  Overview
                                </Button>
                              </Link>
                              {student.status !== 'deactivated' && (
                                <Dropdown>
                                  <DropdownTrigger asChild>
                                    <Button variant="ghost" size="sm" aria-label={`More actions for ${student.name}`}>
                                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                                    </Button>
                                  </DropdownTrigger>
                                  <DropdownContent>
                                    {student.status === 'active' && (
                                      <DropdownItem
                                        onSelect={() => {
                                          setReason('')
                                          setStudentAction({ student, action: 'suspend' })
                                        }}
                                      >
                                        <UserMinus className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                        Suspend
                                      </DropdownItem>
                                    )}
                                    {student.status === 'suspended' && (
                                      <DropdownItem
                                        onSelect={() => {
                                          setReason('')
                                          setStudentAction({ student, action: 'reactivate' })
                                        }}
                                      >
                                        <UserCheck className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                                        Reactivate
                                      </DropdownItem>
                                    )}
                                    <DropdownItem
                                      danger
                                      onSelect={() => {
                                        setReason('')
                                        setStudentAction({ student, action: 'deactivate' })
                                      }}
                                    >
                                      Deactivate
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
                    page={studentsQuery.data.pagination.current_page}
                    lastPage={studentsQuery.data.pagination.last_page}
                    total={studentsQuery.data.pagination.total}
                    onPageChange={setPage}
                  />
                </div>
              </CardBody>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="admins" className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setAdminModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Provision Administrator
            </Button>
          </div>

          {adminsQuery.isLoading ? (
            <Skeleton className="h-40" />
          ) : adminsQuery.error || !adminsQuery.data ? (
            <ErrorState error={adminsQuery.error} onRetry={() => void adminsQuery.refetch()} />
          ) : (
            <Card>
              <CardBody className="p-0">
                {isCompact ? (
                  <ul className="divide-y divide-border">
                    {adminsQuery.data.map((admin) => (
                      <li key={admin.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar name={admin.name} src={admin.avatar_url} size="sm" decorative />
                            <div className="min-w-0">
                              <p className="font-medium text-ink truncate">{admin.name}</p>
                              <p className="text-xs text-ink-muted truncate">{admin.email}</p>
                              {admin.department && (
                                <p className="text-xs text-ink-muted truncate">{admin.department}</p>
                              )}
                            </div>
                          </div>
                          <Badge tone={accountStatusTone(admin.status)} className="shrink-0">
                            {admin.status}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                          <Badge tone={admin.mfa_enabled ? 'success' : 'warning'}>
                            {admin.mfa_enabled ? 'TOTP Active' : 'MFA Pending'}
                          </Badge>
                          <span className="font-mono">
                            Last: {admin.last_login_at ? formatDateTime(admin.last_login_at, timezone) : 'Never'}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableHeaderCell>Administrator</TableHeaderCell>
                        <TableHeaderCell>Status</TableHeaderCell>
                        <TableHeaderCell>MFA</TableHeaderCell>
                        <TableHeaderCell>Last Login</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {adminsQuery.data.map((admin) => (
                        <TableRow key={admin.id}>
                          <TableCell className="max-w-sm">
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar name={admin.name} src={admin.avatar_url} size="sm" decorative />
                              <div className="min-w-0">
                                <div className="font-medium text-ink truncate">{admin.name}</div>
                                <div className="text-xs text-ink-muted truncate">
                                  {admin.email}
                                  {admin.department ? ` · ${admin.department}` : ''}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge tone={accountStatusTone(admin.status)}>{admin.status}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge tone={admin.mfa_enabled ? 'success' : 'warning'}>
                              {admin.mfa_enabled ? 'TOTP Active' : 'Pending'}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                            {admin.last_login_at ? formatDateTime(admin.last_login_at, timezone) : 'Never'}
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
      </Tabs>

      <Dialog open={Boolean(studentAction)} onOpenChange={(open) => !open && setStudentAction(null)}>
        <DialogContent
          title={
            studentAction?.action === 'suspend'
              ? 'Suspend Student Account'
              : studentAction?.action === 'reactivate'
                ? 'Reactivate Student Account'
                : 'Deactivate Student Account'
          }
          description="Student status transitions revoke active sessions when suspended or deactivated and require sudo verification."
        >
          <form onSubmit={(e) => void handleStudentGovernance(e)} className="space-y-4">
            <FormField id="gov-reason" label="Audit Reason" required hint="Minimum 3 characters.">
              <Textarea
                id="gov-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Document the administrative basis for this change…"
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setStudentAction(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={studentAction?.action === 'reactivate' ? 'primary' : 'danger'}
                disabled={reason.trim().length < 3}
                loading={submittingAction}
              >
                Confirm {studentAction?.action}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={adminModalOpen} onOpenChange={setAdminModalOpen}>
        <DialogContent
          title="Provision Administrator"
          description="Only authenticated administrators can create new administrative accounts after sudo verification."
        >
          <form onSubmit={adminForm.handleSubmit(handleCreateAdmin)} className="space-y-4">
            <FormField id="admin-name" label="Full Name" required error={adminForm.formState.errors.name?.message}>
              <Input id="admin-name" {...adminForm.register('name')} />
            </FormField>
            <FormField id="admin-email" label="Email Address" required error={adminForm.formState.errors.email?.message}>
              <Input id="admin-email" type="email" {...adminForm.register('email')} />
            </FormField>
            <FormField
              id="admin-pass"
              label="Temporary Password"
              required
              hint="Minimum 12 characters."
              error={adminForm.formState.errors.password?.message}
            >
              <Input id="admin-pass" type="password" {...adminForm.register('password')} />
            </FormField>
            <FormField
              id="admin-pass-confirm"
              label="Confirm Password"
              required
              error={adminForm.formState.errors.password_confirmation?.message}
            >
              <Input id="admin-pass-confirm" type="password" {...adminForm.register('password_confirmation')} />
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setAdminModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={adminForm.formState.isSubmitting}>
                <Shield className="h-4 w-4" aria-hidden="true" />
                Provision Admin
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {sudoModal}
    </div>
  )
}
