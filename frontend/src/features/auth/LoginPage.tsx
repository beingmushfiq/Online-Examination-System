import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router'
import { Button, Checkbox, FormField, Input } from '@/components/ui'
import { ApiError } from '@/lib/api/error'
import { queryKeys } from '@/lib/query/keys'
import { authApi } from './api'
import { AuthCardLayout } from './AuthCardLayout'
import { loginSchema } from './schemas'
import type { LoginFormValues } from './schemas'

export function LoginPage() {
  const [formError, setFormError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const fromPath = (location.state as { from?: string } | null)?.from

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', remember: false },
  })

  const mutation = useMutation({
    mutationFn: (values: LoginFormValues) => authApi.login(values),
    onSuccess: (data) => {
      setFormError(null)
      if (data.mfa_required) {
        navigate('/mfa-challenge', { replace: true })
        return
      }
      if (data.user) {
        queryClient.setQueryData(queryKeys.auth.me, data.user)
        if (data.user.mfa_enrollment_required) {
          navigate('/account/mfa-enroll', { replace: true })
          return
        }
        const defaultHome = data.user.role === 'admin' ? '/admin' : '/student'
        navigate(fromPath && fromPath !== '/login' ? fromPath : defaultHome, { replace: true })
      }
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError) {
        if (err.kind === 'validation') {
          Object.entries(err.fieldErrors).forEach(([field, messages]) => {
            if (field === 'email' || field === 'password') {
              setError(field, { message: messages[0] ?? 'Invalid value.' })
            }
          })
        }
        setFormError(err.message)
      } else {
        setFormError('Unable to sign in right now. Please try again.')
      }
    },
  })

  return (
    <AuthCardLayout
      title="Sign in"
      subtitle="Enter your institutional credentials to access your workspace."
      footer={
        <p>
          New student?{' '}
          <Link to="/register" className="font-medium text-accent hover:underline">
            Create a student account
          </Link>
        </p>
      }
    >
      <form
        onSubmit={handleSubmit((values) => {
          setFormError(null)
          mutation.mutate(values)
        })}
        className="space-y-4"
        noValidate
      >
        {formError && (
          <div
            role="alert"
            className="rounded-md border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            {formError}
          </div>
        )}

        <FormField id="login-email" label="Email address" required error={errors.email?.message}>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="name@university.edu"
            hasError={Boolean(errors.email)}
            {...register('email')}
          />
        </FormField>

        <FormField id="login-password" label="Password" required error={errors.password?.message}>
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            hasError={Boolean(errors.password)}
            {...register('password')}
          />
        </FormField>

        <div className="flex items-center justify-between pt-0.5">
          <Controller
            control={control}
            name="remember"
            render={({ field }) => (
              <Checkbox
                id="login-remember"
                label="Keep me signed in"
                checked={Boolean(field.value)}
                onCheckedChange={field.onChange}
              />
            )}
          />
          <Link to="/forgot-password" className="text-xs font-medium text-accent hover:underline">
            Forgot password?
          </Link>
        </div>

        <Button type="submit" className="w-full" size="lg" loading={mutation.isPending}>
          Sign in
        </Button>
      </form>
    </AuthCardLayout>
  )
}
