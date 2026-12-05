import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import type { z } from 'zod'
import { Badge, Button, Card, CardBody, CopyButton, FormField, Input, PageHeader, useToast } from '@/components/ui'
import { ApiError } from '@/lib/api/error'
import type { MfaEnrollPayload } from '@/lib/api/types'
import { queryKeys } from '@/lib/query/keys'
import { authApi } from './api'
import { totpCodeSchema } from './schemas'
import { useCurrentUser } from './useAuth'

type CodeValues = z.infer<typeof totpCodeSchema>

export function MfaEnrollPage() {
  const { data: user } = useCurrentUser()
  const [enrollData, setEnrollData] = useState<MfaEnrollPayload | null>(null)
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [copied, setCopied] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { notify } = useToast()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CodeValues>({
    resolver: zodResolver(totpCodeSchema),
    defaultValues: { code: '' },
  })

  const startMutation = useMutation({
    mutationFn: () => authApi.enrollMfa(),
    onSuccess: (payload) => {
      setErrorMsg(null)
      setEnrollData(payload)
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to start enrollment.')
    },
  })

  const confirmMutation = useMutation({
    mutationFn: (values: CodeValues) => authApi.confirmMfa(values.code),
    onSuccess: (payload) => {
      setErrorMsg(null)
      queryClient.setQueryData(queryKeys.auth.me, payload.user)
      setRecoveryCodes(payload.recovery_codes)
      notify({ title: 'Two-factor authentication active', tone: 'success' })
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Verification failed.')
    },
  })

  const copySecret = async () => {
    if (!enrollData) return
    await navigator.clipboard.writeText(enrollData.secret)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="min-h-screen bg-canvas py-12 px-4">
      <div className="max-w-xl mx-auto">
        <PageHeader
          title="Set up two-factor authentication"
          description="Protect your account using a TOTP authenticator app such as Google Authenticator, 1Password, or Authy."
        />

        {user?.mfa_enrollment_required && !recoveryCodes && (
          <div className="mb-5 rounded-md border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning-text">
            Multi-factor authentication is mandatory for administrator accounts before accessing Admin Studio.
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="mb-5 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
            {errorMsg}
          </div>
        )}

        <Card>
          <CardBody className="space-y-6">
            {recoveryCodes ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-success">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    <h2 className="text-base font-semibold">Save your recovery codes</h2>
                  </div>
                  <CopyButton value={recoveryCodes.join('\n')} label="Copy all" size="sm" />
                </div>
                <p className="text-sm text-ink-muted">
                  Each recovery code works once if you lose access to your authenticator device. They
                  will not be shown again.
                </p>
                <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-surface-subtle p-4 font-mono text-sm">
                  {recoveryCodes.map((code) => (
                    <div key={code} className="text-ink">
                      {code}
                    </div>
                  ))}
                </div>
                <Button
                  className="w-full"
                  onClick={() => navigate(user?.role === 'admin' ? '/admin' : '/account/security', { replace: true })}
                >
                  I have stored these codes safely
                </Button>
              </div>
            ) : !enrollData ? (
              <div className="space-y-4">
                <p className="text-sm text-ink-muted">
                  Generate a secret key to scan with your authenticator app, then enter the 6-digit
                  code to confirm enrollment.
                </p>
                <Button onClick={() => startMutation.mutate()} loading={startMutation.isPending}>
                  Generate authenticator QR code
                </Button>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <img
                    src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(enrollData.qr_svg)}`}
                    alt="TOTP authenticator QR code"
                    className="h-44 w-44 rounded-md border border-border bg-white p-2 shrink-0"
                  />
                  <div className="space-y-2 min-w-0 flex-1">
                    <Badge tone="neutral">Manual setup key</Badge>
                    <p className="font-mono text-xs break-all rounded-md border border-border bg-surface-subtle p-2.5 text-ink">
                      {enrollData.secret}
                    </p>
                    <Button variant="secondary" size="sm" onClick={copySecret}>
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copied' : 'Copy secret key'}
                    </Button>
                  </div>
                </div>

                <form
                  onSubmit={handleSubmit((v) => confirmMutation.mutate(v))}
                  className="space-y-4 border-t border-border pt-5"
                  noValidate
                >
                  <FormField
                    id="confirm-mfa-code"
                    label="Enter 6-digit confirmation code"
                    required
                    error={errors.code?.message}
                  >
                    <Input
                      id="confirm-mfa-code"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="000000"
                      className="font-mono tracking-[0.3em]"
                      hasError={Boolean(errors.code)}
                      {...register('code')}
                    />
                  </FormField>
                  <Button type="submit" loading={confirmMutation.isPending}>
                    Verify and enable MFA
                  </Button>
                </form>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
