import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { Button, ErrorState, Skeleton } from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import type { UserRole } from '@/lib/api/types'

function FullPageLoader() {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-3" aria-label="Loading session">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    </div>
  )
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { data: user, isLoading, error, refetch } = useCurrentUser()
  const location = useLocation()

  if (isLoading) {
    return <FullPageLoader />
  }

  if (error) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <ErrorState error={error} onRetry={() => void refetch()} />
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  return <>{children}</>
}

export function RequireRole({ allowedRole, children }: { allowedRole: UserRole; children: ReactNode }) {
  const { data: user, isLoading } = useCurrentUser()
  const location = useLocation()

  if (isLoading) {
    return <FullPageLoader />
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  if (user.role !== allowedRole) {
    const home = user.role === 'admin' ? '/admin' : '/student'
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <ErrorState
            kind="forbidden"
            title="Access Restricted"
            message="Your account does not have permission to open this workspace."
            action={
              <Link to={home}>
                <Button size="sm">Return to your workspace</Button>
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  if (allowedRole === 'admin' && user.mfa_enrollment_required && location.pathname !== '/account/mfa-enroll') {
    return <Navigate to="/account/mfa-enroll" replace />
  }

  return <>{children}</>
}

export function GuestOnly({ children }: { children: ReactNode }) {
  const { data: user, isLoading } = useCurrentUser()

  if (isLoading) {
    return <FullPageLoader />
  }

  if (user) {
    if (user.mfa_enrollment_required) {
      return <Navigate to="/account/mfa-enroll" replace />
    }
    return <Navigate to={user.role === 'admin' ? '/admin' : '/student'} replace />
  }

  return <>{children}</>
}
