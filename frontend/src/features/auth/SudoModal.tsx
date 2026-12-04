import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { Button, Dialog, DialogContent, FormField, Input, useToast } from '@/components/ui'
import { ApiError } from '@/lib/api/error'
import { queryKeys } from '@/lib/query/keys'
import { authApi } from './api'
import { sudoSchema } from './schemas'

type SudoValues = z.infer<typeof sudoSchema>

export interface SudoModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  requireTotp: boolean
  onConfirmed: () => void
}

export function SudoModal({ open, onOpenChange, requireTotp, onConfirmed }: SudoModalProps) {
  const queryClient = useQueryClient()
  const { notify } = useToast()

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<SudoValues>({
    resolver: zodResolver(sudoSchema),
    defaultValues: { password: '', totp_code: '' },
  })

  const mutation = useMutation({
    mutationFn: (values: SudoValues) =>
      authApi.confirmAccess({
        password: values.password,
        ...(values.totp_code ? { totp_code: values.totp_code } : {}),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.auth.me })
      reset()
      onOpenChange(false)
      notify({ title: 'Elevated access confirmed', description: 'Valid for 15 minutes.', tone: 'success' })
      onConfirmed()
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null
      setError('password', { message: apiErr?.message ?? 'Unable to verify credentials.' })
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Confirm your identity"
        description="This sensitive action requires re-entering your credentials."
      >
        <form
          onSubmit={handleSubmit((values) => mutation.mutate(values))}
          className="space-y-4"
          noValidate
        >
          <FormField id="sudo-password" label="Password" required error={errors.password?.message}>
            <Input
              id="sudo-password"
              type="password"
              autoComplete="current-password"
              hasError={Boolean(errors.password)}
              {...register('password')}
            />
          </FormField>

          {requireTotp && (
            <FormField
              id="sudo-totp"
              label="Authenticator Code"
              required
              error={errors.totp_code?.message}
              hint="Enter the 6-digit code from your authenticator app."
            >
              <Input
                id="sudo-totp"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                className="font-mono tracking-widest"
                hasError={Boolean(errors.totp_code)}
                {...register('totp_code')}
              />
            </FormField>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              Confirm access
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
