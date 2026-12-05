import {
  AlertCircle,
  Clock,
  Lock,
  RefreshCw,
  SearchX,
  ServerCrash,
  ShieldAlert,
  WifiOff,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { ApiError } from '@/lib/api/error'
import type { ErrorKind } from '@/lib/api/error'
import { cn } from '@/lib/cn'
import { Button } from './Button'
import { CopyButton } from './CopyButton'

export interface ErrorStateProps {
  error?: unknown
  kind?: ErrorKind
  title?: string
  message?: string
  requestId?: string | null
  onRetry?: () => void
  action?: ReactNode
  className?: string
}

const defaultsByKind: Record<ErrorKind, { title: string; icon: typeof AlertCircle }> = {
  bad_request: { title: 'Invalid Request', icon: AlertCircle },
  unauthenticated: { title: 'Sign-In Required', icon: Lock },
  forbidden: { title: 'Access Restricted', icon: ShieldAlert },
  not_found: { title: 'Not Found', icon: SearchX },
  conflict: { title: 'State Conflict', icon: AlertCircle },
  csrf_mismatch: { title: 'Session Security Token Expired', icon: RefreshCw },
  validation: { title: 'Validation Error', icon: AlertCircle },
  rate_limited: { title: 'Too Many Requests', icon: Clock },
  server_error: { title: 'Unexpected Server Error', icon: ServerCrash },
  service_unavailable: { title: 'Service Temporarily Unavailable', icon: ServerCrash },
  timeout: { title: 'Connection Timed Out', icon: Clock },
  network: { title: 'Connection Interrupted', icon: WifiOff },
  unknown: { title: 'Something Went Wrong', icon: AlertCircle },
}

export function ErrorState({
  error,
  kind: kindOverride,
  title,
  message,
  requestId,
  onRetry,
  action,
  className,
}: ErrorStateProps) {
  const apiError = error instanceof ApiError ? error : null
  const kind: ErrorKind = kindOverride ?? apiError?.kind ?? 'unknown'
  const meta = defaultsByKind[kind]
  const Icon = meta.icon
  const resolvedMessage = message ?? apiError?.message ?? 'An unexpected error occurred.'
  const resolvedRequestId = requestId ?? apiError?.requestId ?? null

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center text-center px-6 py-10 rounded-lg border border-danger/25 bg-surface',
        className,
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-danger-soft text-danger">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="text-base font-semibold text-ink">{title ?? meta.title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-ink-muted">{resolvedMessage}</p>
      {resolvedRequestId && (
        <div className="mt-2.5 inline-flex items-center gap-2 rounded-md border border-border bg-surface-subtle/60 px-2.5 py-1">
          <span className="font-mono text-xs text-ink-subtle">Ref: {resolvedRequestId}</span>
          <CopyButton value={resolvedRequestId} label="Copy ref" />
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </Button>
        )}
        {action}
      </div>
    </div>
  )
}
