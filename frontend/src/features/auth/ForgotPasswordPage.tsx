import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import type { z } from 'zod'
import { Button, FormField, Input } from '@/components/ui'
import { ApiError } from '@/lib/api/error'
import { authApi } from './api'
import { AuthCardLayout } from './AuthCardLayout'
import { forgotPasswordSchema } from './schemas'

type Values = z.infer<typeof forgotPasswordSchema>

export function ForgotPasswordPage() {
  const [doneMessage, setDoneMessage] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  const mutation = useMutation({
    mutationFn: (values: Values) => authApi.forgotPassword(values.email),
    onSuccess: (message) => {
      setErrorMsg(null)
      setDoneMessage(message)
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to send reset link.')
    },
  })

  return (
    <AuthCardLayout
      title="Reset password"
      subtitle="We will email a secure recovery link if your address is registered."
      footer={
        <Link to="/login" className="font-medium text-accent hover:underline">
          Back to sign in
        </Link>
      }
    >
      {doneMessage ? (
        <div role="status" className="rounded-md border border-success/30 bg-success-soft p-4 text-sm text-ink">
          <p className="font-medium text-success">Check your inbox</p>
          <p className="mt-1 text-ink-muted">{doneMessage}</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4" noValidate>
          {errorMsg && (
            <div role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
              {errorMsg}
            </div>
          )}
          <FormField id="forgot-email" label="Email address" required error={errors.email?.message}>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              hasError={Boolean(errors.email)}
              {...register('email')}
            />
          </FormField>
          <Button type="submit" className="w-full" size="lg" loading={mutation.isPending}>
            Send recovery link
          </Button>
        </form>
      )}
    </AuthCardLayout>
  )
}
