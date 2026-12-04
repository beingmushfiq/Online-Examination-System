import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { Button, FormField, Input } from '@/components/ui'
import { ApiError } from '@/lib/api/error'
import { queryKeys } from '@/lib/query/keys'
import { authApi } from './api'
import { AuthCardLayout } from './AuthCardLayout'
import { registerSchema } from './schemas'
import type { RegisterFormValues } from './schemas'

export function RegisterPage() {
  const [formError, setFormError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', password_confirmation: '' },
  })

  const mutation = useMutation({
    mutationFn: (values: RegisterFormValues) => authApi.register(values),
    onSuccess: (user) => {
      queryClient.setQueryData(queryKeys.auth.me, user)
      navigate('/student', { replace: true })
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError) {
        if (err.kind === 'validation') {
          Object.entries(err.fieldErrors).forEach(([field, messages]) => {
            if (
              field === 'name' ||
              field === 'email' ||
              field === 'password' ||
              field === 'password_confirmation'
            ) {
              setError(field, { message: messages[0] ?? 'Invalid value.' })
            }
          })
        }
        setFormError(err.message)
      } else {
        setFormError('Unable to complete registration. Please try again.')
      }
    },
  })

  return (
    <AuthCardLayout
      title="Student registration"
      subtitle="Create your student account to view and take scheduled examinations."
      footer={
        <p>
          Already registered?{' '}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Sign in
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

        <FormField id="reg-name" label="Full name" required error={errors.name?.message}>
          <Input
            id="reg-name"
            autoComplete="name"
            placeholder="e.g. Amina Rahman"
            hasError={Boolean(errors.name)}
            {...register('name')}
          />
        </FormField>

        <FormField id="reg-email" label="Email address" required error={errors.email?.message}>
          <Input
            id="reg-email"
            type="email"
            autoComplete="email"
            placeholder="name@university.edu"
            hasError={Boolean(errors.email)}
            {...register('email')}
          />
        </FormField>

        <FormField
          id="reg-password"
          label="Password"
          required
          hint="Minimum 10 characters with uppercase, lowercase, and a number."
          error={errors.password?.message}
        >
          <Input
            id="reg-password"
            type="password"
            autoComplete="new-password"
            hasError={Boolean(errors.password)}
            {...register('password')}
          />
        </FormField>

        <FormField
          id="reg-confirm"
          label="Confirm password"
          required
          error={errors.password_confirmation?.message}
        >
          <Input
            id="reg-confirm"
            type="password"
            autoComplete="new-password"
            hasError={Boolean(errors.password_confirmation)}
            {...register('password_confirmation')}
          />
        </FormField>

        <Button type="submit" className="w-full" size="lg" loading={mutation.isPending}>
          Create student account
        </Button>
      </form>
    </AuthCardLayout>
  )
}
