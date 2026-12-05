import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { Toaster, toast } from 'sonner'
import { useTheme } from '@/lib/theme/theme'

export type ToastTone = 'info' | 'success' | 'warning' | 'danger'

export interface ToastInput {
  id?: string
  title: string
  description?: string
  tone?: ToastTone
  duration?: number
  action?: {
    label: string
    onClick: () => void
  }
}

interface ToastContextValue {
  notify: (input: ToastInput) => string | number
  loading: (title: string, description?: string, id?: string) => string | number
  dismiss: (id?: string | number) => void
  promise: typeof toast.promise
}

export function triggerAppToast(input: ToastInput): string | number {
  const options = {
    id: input.id,
    description: input.description,
    duration: input.duration ?? (input.tone === 'danger' ? 6000 : 4200),
    action: input.action
      ? {
          label: input.action.label,
          onClick: input.action.onClick,
        }
      : undefined,
  }

  switch (input.tone) {
    case 'success':
      return toast.success(input.title, options)
    case 'danger':
      return toast.error(input.title, options)
    case 'warning':
      return toast.warning(input.title, options)
    case 'info':
    default:
      return toast.info(input.title, options)
  }
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const { resolvedTheme } = useTheme()

  const notify = useCallback((input: ToastInput) => triggerAppToast(input), [])
  const loading = useCallback(
    (title: string, description?: string, id?: string) =>
      toast.loading(title, { id, description }),
    [],
  )
  const dismiss = useCallback((id?: string | number) => {
    toast.dismiss(id)
  }, [])

  const value = useMemo(
    () => ({
      notify,
      loading,
      dismiss,
      promise: toast.promise,
    }),
    [notify, loading, dismiss],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toaster
        theme={resolvedTheme}
        position="bottom-right"
        closeButton
        visibleToasts={4}
        gap={8}
        toastOptions={{
          classNames: {
            toast:
              '!bg-surface !text-ink !border !border-border !shadow-sm !rounded-md !font-sans',
            title: '!text-sm !font-semibold !text-ink',
            description: '!text-xs !text-ink-muted',
            actionButton:
              '!bg-accent !text-accent-fg hover:!bg-accent-hover !text-xs !font-medium !rounded-sm',
            cancelButton: '!bg-surface-subtle !text-ink !text-xs !rounded-sm',
            closeButton: '!bg-surface !border !border-border !text-ink-muted hover:!text-ink',
            success: '!border-l-4 !border-l-success',
            error: '!border-l-4 !border-l-danger',
            warning: '!border-l-4 !border-l-warning',
            info: '!border-l-4 !border-l-accent',
          },
        }}
      />
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider')
  }
  return ctx
}
