import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { Button, FormField, Input, PasswordInput } from '@/components/ui'
import { ApiError } from '@/lib/api/error'
import { queryKeys } from '@/lib/query/keys'
import { authApi } from './api'
import { AuthCardLayout } from './AuthCardLayout'
import { registerSchema } from './schemas'
import type { RegisterFormValues } from './schemas'

export function RegisterPage() {
  const [formError, setFormError] = useState<string | null>(null)
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      student_id: '',
      department: '',
      batch: '',
      phone: '',
      password: '',
      password_confirmation: '',
    },
  })

  const mutation = useMutation({
    mutationFn: (values: RegisterFormValues) => authApi.register(values),
    onSuccess: (result) => {
      if (result.verification_required || !result.user) {
        setVerificationNotice(
          result.message || 'Account created. Verify your email address before signing in.',
        )
        return
      }
      queryClient.setQueryData(queryKeys.auth.me, result.user)
      navigate('/student', { replace: true })
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError) {
        if (err.kind === 'validation') {
          Object.entries(err.fieldErrors).forEach(([field, messages]) => {
            if (
              field === 'name' ||
              field === 'email' ||
              field === 'student_id' ||
              field === 'phone' ||
              field === 'department' ||
              field === 'batch' ||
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
        {verificationNotice && (
          <div
            role="status"
            className="rounded-md border border-success/30 bg-success-soft px-3.5 py-2.5 text-sm text-success"
          >
            {verificationNotice}{' '}
            <Link to="/login" className="font-medium underline">
              Go to sign in
            </Link>
          </div>
        )}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField id="reg-student-id" label="Student ID (Optional)" error={errors.student_id?.message}>
            <Input
              id="reg-student-id"
              placeholder="e.g. 2233081416"
              hasError={Boolean(errors.student_id)}
              {...register('student_id')}
            />
          </FormField>

          <FormField id="reg-batch" label="Batch / Cohort (Optional)" error={errors.batch?.message}>
            <Input
              id="reg-batch"
              placeholder="e.g. CSE-22"
              hasError={Boolean(errors.batch)}
              {...register('batch')}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField id="reg-department" label="Department (Optional)" error={errors.department?.message}>
            <Input
              id="reg-department"
              placeholder="e.g. Computer Science & Engineering"
              hasError={Boolean(errors.department)}
              {...register('department')}
            />
          </FormField>

          <FormField id="reg-phone" label="Phone (Optional)" error={errors.phone?.message}>
            <Input
              id="reg-phone"
              placeholder="e.g. +880 1711-000000"
              hasError={Boolean(errors.phone)}
              {...register('phone')}
            />
          </FormField>
        </div>

        <FormField
          id="reg-password"
          label="Password"
          required
          hint="Minimum 10 characters with uppercase, lowercase, and a number."
          error={errors.password?.message}
        >
          <PasswordInput
            id="reg-password"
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
          <PasswordInput
            id="reg-confirm"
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
