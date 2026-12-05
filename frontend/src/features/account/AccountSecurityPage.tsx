import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, KeyRound, Laptop, ShieldCheck, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import type { z } from 'zod'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  PageHeader,
  PasswordInput,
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
  useToast,
} from '@/components/ui'
import { authApi } from '@/features/auth/api'
import { updatePasswordSchema, updateProfileSchema } from '@/features/auth/schemas'
import { SudoModal } from '@/features/auth/SudoModal'
import { useCurrentUser } from '@/features/auth/useAuth'
import { ApiError } from '@/lib/api/error'
import { queryKeys } from '@/lib/query/keys'
import { ThemePreferenceSelector } from '@/lib/theme/theme'
import { formatDateTime } from '@/lib/time/format'
import { useIsCompactViewport } from '@/lib/ui/useIsCompactViewport'

type ProfileValues = z.infer<typeof updateProfileSchema>
type PasswordValues = z.infer<typeof updatePasswordSchema>

export function AccountSecurityPage() {
  const { data: user } = useCurrentUser()
  const queryClient = useQueryClient()
  const { notify } = useToast()
  const [sudoAction, setSudoAction] = useState<'regen' | 'disable' | null>(null)
  const [newCodes, setNewCodes] = useState<string[] | null>(null)
  const avatarInputRef = useRef<HTMLInputElement | null>(null)
  const isCompact = useIsCompactViewport()

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(updateProfileSchema),
    values: {
      name: user?.name ?? '',
      phone: user?.phone ?? '',
      department: user?.department ?? '',
      batch: user?.batch ?? '',
    },
  })

  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: { current_password: '', password: '', password_confirmation: '' },
  })

  const sessionsQuery = useQuery({
    queryKey: queryKeys.auth.sessions,
    queryFn: ({ signal }) => authApi.listSessions(signal),
  })

  const profileMutation = useMutation({
    mutationFn: (v: ProfileValues) =>
      authApi.updateProfile({
        name: v.name,
        phone: v.phone?.trim() || null,
        department: v.department?.trim() || null,
        batch: v.batch?.trim() || null,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.auth.me, updated)
      notify({ title: 'Profile updated', tone: 'success' })
    },
    onError: (err: unknown) => {
      notify({
        title: 'Update failed',
        description: err instanceof ApiError ? err.message : 'Unable to save profile.',
        tone: 'danger',
      })
    },
  })

  const uploadAvatarMutation = useMutation({
    mutationFn: (file: File) => authApi.uploadAvatar(file),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.auth.me, updated)
      notify({ title: 'Profile photo updated', tone: 'success' })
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
    mutationFn: () => authApi.deleteAvatar(),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.auth.me, updated)
      notify({ title: 'Profile photo removed', tone: 'info' })
    },
    onError: (err: unknown) => {
      notify({
        title: 'Unable to remove photo',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        tone: 'danger',
      })
    },
  })

  const handleAvatarSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      notify({
        title: 'Unsupported image format',
        description: 'Please upload a JPG, PNG, or WebP image.',
        tone: 'danger',
      })
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      notify({
        title: 'Image file too large',
        description: 'Maximum profile photo size is 2 MB.',
        tone: 'danger',
      })
      return
    }

    uploadAvatarMutation.mutate(file)
  }

  const passwordMutation = useMutation({
    mutationFn: (v: PasswordValues) => authApi.updatePassword(v),
    onSuccess: (msg) => {
      passwordForm.reset()
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.sessions })
      notify({ title: 'Password updated', description: msg, tone: 'success' })
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError && err.kind === 'validation') {
        Object.entries(err.fieldErrors).forEach(([field, msgs]) => {
          if (field === 'current_password' || field === 'password' || field === 'password_confirmation') {
            passwordForm.setError(field, { message: msgs[0] ?? 'Invalid value.' })
          }
        })
      }
      notify({
        title: 'Password change failed',
        description: err instanceof ApiError ? err.message : 'Unable to update password.',
        tone: 'danger',
      })
    },
  })

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) => authApi.revokeSession(sessionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.sessions })
      notify({ title: 'Session revoked', tone: 'success' })
    },
    onError: (err: unknown) => {
      notify({
        title: 'Could not revoke session',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        tone: 'danger',
      })
    },
  })

  const regenMutation = useMutation({
    mutationFn: () => authApi.regenerateRecoveryCodes(),
    onSuccess: (codes) => {
      setNewCodes(codes)
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.me })
      notify({ title: 'Recovery codes regenerated', tone: 'success' })
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError && err.code === 'SUDO_REQUIRED') {
        setSudoAction('regen')
        return
      }
      notify({
        title: 'Action failed',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        tone: 'danger',
      })
    },
  })

  const disableMfaMutation = useMutation({
    mutationFn: () => authApi.disableMfa(),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.auth.me, updated)
      setNewCodes(null)
      notify({ title: 'MFA disabled', tone: 'warning' })
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError && err.code === 'SUDO_REQUIRED') {
        setSudoAction('disable')
        return
      }
      notify({
        title: 'Could not disable MFA',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        tone: 'danger',
      })
    },
  })

  const runAfterSudo = () => {
    const action = sudoAction
    setSudoAction(null)
    if (action === 'regen') regenMutation.mutate()
    if (action === 'disable') disableMfaMutation.mutate()
  }

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        title="Account & Security"
        description="Manage your profile details, password, two-factor authentication, and active browser sessions."
        breadcrumbs={[
          { label: user?.role === 'admin' ? 'Admin Studio' : 'Student Portal', to: user?.role === 'admin' ? '/admin' : '/student' },
          { label: 'Account & Security' },
        ]}
      />

      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile">Profile & Password</TabsTrigger>
          <TabsTrigger value="mfa">Two-Factor Auth</TabsTrigger>
          <TabsTrigger value="sessions">Active Sessions</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="space-y-6">
          <Card>
            <CardHeader>
              <h2 className="text-base font-semibold text-ink">Appearance &amp; theme</h2>
            </CardHeader>
            <CardBody className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">Interface theme preference</p>
                <p className="text-xs text-ink-muted">
                  Choose Light, Dark, or follow your operating system preference automatically.
                </p>
              </div>
              <ThemePreferenceSelector />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="text-base font-semibold text-ink">Profile photo</h2>
            </CardHeader>
            <CardBody className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <Avatar name={user?.name} src={user?.avatar_url} size="xl" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-ink">{user?.name ?? 'User Account'}</p>
                  <p className="text-xs text-ink-muted">
                    JPG, PNG, or WebP up to 2 MB. Center-cropped to square automatically.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  aria-label="Choose profile photo"
                  onChange={handleAvatarSelected}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={uploadAvatarMutation.isPending}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  {user?.avatar_url ? 'Change photo' : 'Upload photo'}
                </Button>
                {user?.avatar_url && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-danger hover:text-danger"
                    loading={deleteAvatarMutation.isPending}
                    onClick={() => deleteAvatarMutation.mutate()}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Remove
                  </Button>
                )}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="text-base font-semibold text-ink">Profile information</h2>
            </CardHeader>
            <CardBody>
              <form
                onSubmit={profileForm.handleSubmit((v) => profileMutation.mutate(v))}
                className="space-y-4 max-w-lg"
                noValidate
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField id="acc-name" label="Full name" required error={profileForm.formState.errors.name?.message}>
                    <Input id="acc-name" {...profileForm.register('name')} />
                  </FormField>
                  <FormField id="acc-email" label="Email address" hint="Fixed for academic integrity.">
                    <Input id="acc-email" value={user?.email ?? ''} disabled />
                  </FormField>
                </div>
                {user?.role === 'student' && (
                  <FormField id="acc-student-id" label="Student ID" hint="Managed by institution administrators.">
                    <Input id="acc-student-id" value={user?.student_id ?? 'Not assigned'} disabled />
                  </FormField>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField id="acc-phone" label="Phone number" error={profileForm.formState.errors.phone?.message}>
                    <Input id="acc-phone" placeholder="e.g. +880 1711-000000" {...profileForm.register('phone')} />
                  </FormField>
                  <FormField id="acc-dept" label="Department" error={profileForm.formState.errors.department?.message}>
                    <Input
                      id="acc-dept"
                      placeholder="e.g. Computer Science & Engineering"
                      {...profileForm.register('department')}
                    />
                  </FormField>
                </div>
                {user?.role === 'student' && (
                  <FormField id="acc-batch" label="Batch / Cohort" error={profileForm.formState.errors.batch?.message}>
                    <Input id="acc-batch" placeholder="e.g. CSE-22" {...profileForm.register('batch')} />
                  </FormField>
                )}
                <Button type="submit" loading={profileMutation.isPending}>
                  Save profile
                </Button>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="text-base font-semibold text-ink">Change password</h2>
            </CardHeader>
            <CardBody>
              <form
                onSubmit={passwordForm.handleSubmit((v) => passwordMutation.mutate(v))}
                className="space-y-4 max-w-md"
                noValidate
              >
                <FormField
                  id="pwd-current"
                  label="Current password"
                  required
                  error={passwordForm.formState.errors.current_password?.message}
                >
                  <PasswordInput id="pwd-current" {...passwordForm.register('current_password')} />
                </FormField>
                <FormField
                  id="pwd-new"
                  label="New password"
                  required
                  hint="Minimum 10 characters with uppercase, lowercase, and a number."
                  error={passwordForm.formState.errors.password?.message}
                >
                  <PasswordInput id="pwd-new" {...passwordForm.register('password')} />
                </FormField>
                <FormField
                  id="pwd-confirm"
                  label="Confirm new password"
                  required
                  error={passwordForm.formState.errors.password_confirmation?.message}
                >
                  <PasswordInput id="pwd-confirm" {...passwordForm.register('password_confirmation')} />
                </FormField>
                <Button type="submit" loading={passwordMutation.isPending}>
                  Update password
                </Button>
              </form>
            </CardBody>
          </Card>
        </TabsContent>

        <TabsContent value="mfa" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-accent" aria-hidden="true" />
                <h2 className="text-base font-semibold text-ink">Authenticator App (TOTP)</h2>
              </div>
              <Badge tone={user?.mfa_enabled ? 'success' : 'warning'}>
                {user?.mfa_enabled ? 'Enabled' : 'Not enrolled'}
              </Badge>
            </CardHeader>
            <CardBody className="space-y-4">
              {user?.mfa_enabled ? (
                <>
                  <p className="text-sm text-ink-muted">
                    Two-factor authentication is active. Remaining single-use recovery codes:{' '}
                    <strong className="font-mono text-ink">{user.mfa_recovery_codes_remaining}</strong>.
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      variant="secondary"
                      onClick={() => regenMutation.mutate()}
                      loading={regenMutation.isPending}
                    >
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      Regenerate recovery codes
                    </Button>
                    {!user.mfa_required && (
                      <Button
                        variant="danger"
                        onClick={() => disableMfaMutation.mutate()}
                        loading={disableMfaMutation.isPending}
                      >
                        Disable MFA
                      </Button>
                    )}
                  </div>
                  {newCodes && (
                    <div className="rounded-md border border-border bg-surface-subtle p-4 space-y-2">
                      <p className="text-xs font-medium text-ink">New recovery codes (shown once):</p>
                      <div className="grid grid-cols-2 gap-2 font-mono text-sm">
                        {newCodes.map((c) => (
                          <div key={c}>{c}</div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-ink-muted">
                    Add a time-based one-time password app to protect your account against credential
                    compromise.
                  </p>
                  <Link to="/account/mfa-enroll">
                    <Button>Set up authenticator app</Button>
                  </Link>
                </div>
              )}
            </CardBody>
          </Card>
        </TabsContent>

        <TabsContent value="sessions">
          {sessionsQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : sessionsQuery.error ? (
            <ErrorState error={sessionsQuery.error} onRetry={() => void sessionsQuery.refetch()} />
          ) : !sessionsQuery.data || sessionsQuery.data.length === 0 ? (
            <EmptyState
              icon={<Laptop className="h-5 w-5" />}
              title="No active sessions recorded"
              description="Your authenticated browser sessions will appear here."
            />
          ) : (
            <Card>
              <CardBody className="p-0">
                {isCompact ? (
                  <ul className="divide-y divide-border">
                    {sessionsQuery.data.map((session) => (
                      <li key={session.id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-ink break-words">
                            {session.user_agent ?? 'Unknown browser'}
                          </p>
                          {session.is_current && (
                            <Badge tone="success" className="shrink-0">
                              Current
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted font-mono">
                          <span>{session.ip_prefix ?? '—'}</span>
                          <span>{formatDateTime(session.last_active_at, user?.display_timezone)}</span>
                        </div>
                        {!session.is_current && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-danger hover:text-danger"
                            onClick={() => revokeMutation.mutate(session.id)}
                            loading={revokeMutation.isPending}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Revoke
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableHeaderCell>Device / Browser</TableHeaderCell>
                        <TableHeaderCell>Network Prefix</TableHeaderCell>
                        <TableHeaderCell>Last Activity</TableHeaderCell>
                        <TableHeaderCell className="text-right">Action</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {sessionsQuery.data.map((session) => (
                        <TableRow key={session.id}>
                          <TableCell className="max-w-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="truncate">{session.user_agent ?? 'Unknown browser'}</span>
                              {session.is_current && (
                                <Badge tone="success" className="shrink-0">
                                  Current
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                            {session.ip_prefix ?? '—'}
                          </TableCell>
                          <TableCell className="text-xs text-ink-muted whitespace-nowrap">
                            {formatDateTime(session.last_active_at, user?.display_timezone)}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            {!session.is_current && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => revokeMutation.mutate(session.id)}
                                loading={revokeMutation.isPending}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                                Revoke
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
      </Tabs>

      <SudoModal
        open={sudoAction !== null}
        onOpenChange={(open) => {
          if (!open) setSudoAction(null)
        }}
        requireTotp={Boolean(user?.mfa_enabled)}
        onConfirmed={runAfterSudo}
      />
    </div>
  )
}
