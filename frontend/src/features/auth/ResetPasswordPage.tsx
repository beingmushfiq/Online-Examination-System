import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { z } from 'zod'
import { Button, FormField, Input, useToast } from '@/components/ui'
import { ApiError } from '@/lib/api/error'
import { authApi } from './api'
import { AuthCardLayout } from './AuthCardLayout'
import { resetPasswordSchema } from './schemas'

type Values = z.infer<typeof resetPasswordSchema>

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const navigate = useNavigate()
  const { notify } = useToast()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token: params.get('token') ?? '',
      email: params.get('email') ?? '',
      password: '',
      password_confirmation: '',
    },
  })

  const mutation = useMutation({
    mutationFn: (values: Values) => authApi.resetPassword(values),
    onSuccess: (msg) => {
      notify({ title: 'Password reset', description: msg, tone: 'success' })
      navigate('/login', { replace: true })
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to reset password.')
    },
  })

  return (
    <AuthCardLayout
      title="Choose a new password"
      subtitle="Resetting your password will sign out all other active sessions."
      footer={
        <Link to="/login" className="font-medium text-accent hover:underline">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4" noValidate>
        {errorMsg && (
          <div role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
            {errorMsg}
          </div>
        )}
        <input type="hidden" {...register('token')} />
        <FormField id="reset-email" label="Email address" required error={errors.email?.message}>
          <Input id="reset-email" type="email" hasError={Boolean(errors.email)} {...register('email')} />
        </FormField>
        <FormField
          id="reset-password"
          label="New password"
          required
          hint="Minimum 10 characters with uppercase, lowercase, and a number."
          error={errors.password?.message}
        >
          <Input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            hasError={Boolean(errors.password)}
            {...register('password')}
          />
        </FormField>
        <FormField
          id="reset-confirm"
          label="Confirm new password"
          required
          error={errors.password_confirmation?.message}
        >
          <Input
            id="reset-confirm"
            type="password"
            autoComplete="new-password"
            hasError={Boolean(errors.password_confirmation)}
            {...register('password_confirmation')}
          />
        </FormField>
        <Button type="submit" className="w-full" size="lg" loading={mutation.isPending}>
          Update password
        </Button>
      </form>
    </AuthCardLayout>
  )
}
