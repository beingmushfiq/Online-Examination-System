import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import type { z } from 'zod'
import { Button, FormField, Input } from '@/components/ui'
import { ApiError } from '@/lib/api/error'
import { queryKeys } from '@/lib/query/keys'
import { authApi } from './api'
import { AuthCardLayout } from './AuthCardLayout'
import { recoveryCodeSchema, totpCodeSchema } from './schemas'

type TotpValues = z.infer<typeof totpCodeSchema>
type RecoveryValues = z.infer<typeof recoveryCodeSchema>

export function MfaChallengePage() {
  const [useRecovery, setUseRecovery] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const totpForm = useForm<TotpValues>({
    resolver: zodResolver(totpCodeSchema),
    defaultValues: { code: '' },
  })

  const recoveryForm = useForm<RecoveryValues>({
    resolver: zodResolver(recoveryCodeSchema),
    defaultValues: { recovery_code: '' },
  })

  const mutation = useMutation({
    mutationFn: (payload: { code?: string; recovery_code?: string }) => authApi.mfaChallenge(payload),
    onSuccess: (user) => {
      queryClient.setQueryData(queryKeys.auth.me, user)
      navigate(user.role === 'admin' ? '/admin' : '/student', { replace: true })
    },
    onError: (err: unknown) => {
      setFormError(err instanceof ApiError ? err.message : 'Verification failed.')
    },
  })

  return (
    <AuthCardLayout
      title="Two-factor verification"
      subtitle={
        useRecovery
          ? 'Enter one of your single-use recovery codes.'
          : 'Enter the 6-digit code from your authenticator app.'
      }
      footer={
        <div className="space-y-2">
          <button
            type="button"
            className="text-sm font-medium text-accent hover:underline cursor-pointer"
            onClick={() => {
              setFormError(null)
              setUseRecovery((v) => !v)
            }}
          >
            {useRecovery ? 'Use authenticator app code instead' : 'Use a recovery code instead'}
          </button>
          <div>
            <Link to="/login" className="text-xs text-ink-muted hover:text-ink">
              Return to sign in
            </Link>
          </div>
        </div>
      }
    >
      {formError && (
        <div role="alert" className="mb-4 rounded-md border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {formError}
        </div>
      )}

      {useRecovery ? (
        <form
          onSubmit={recoveryForm.handleSubmit((v) => {
            setFormError(null)
            mutation.mutate({ recovery_code: v.recovery_code })
          })}
          className="space-y-4"
          noValidate
        >
          <FormField
            id="mfa-recovery"
            label="Recovery code"
            required
            error={recoveryForm.formState.errors.recovery_code?.message}
          >
            <Input
              id="mfa-recovery"
              placeholder="XXXXX-XXXXX"
              className="font-mono uppercase tracking-wider"
              hasError={Boolean(recoveryForm.formState.errors.recovery_code)}
              {...recoveryForm.register('recovery_code')}
            />
          </FormField>
          <Button type="submit" className="w-full" size="lg" loading={mutation.isPending}>
            Verify recovery code
          </Button>
        </form>
      ) : (
        <form
          onSubmit={totpForm.handleSubmit((v) => {
            setFormError(null)
            mutation.mutate({ code: v.code })
          })}
          className="space-y-4"
          noValidate
        >
          <FormField
            id="mfa-code"
            label="Authenticator code"
            required
            error={totpForm.formState.errors.code?.message}
          >
            <Input
              id="mfa-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              className="font-mono text-center text-lg tracking-[0.35em]"
              hasError={Boolean(totpForm.formState.errors.code)}
              {...totpForm.register('code')}
            />
          </FormField>
          <Button type="submit" className="w-full" size="lg" loading={mutation.isPending}>
            Verify and continue
          </Button>
        </form>
      )}
    </AuthCardLayout>
  )
}
