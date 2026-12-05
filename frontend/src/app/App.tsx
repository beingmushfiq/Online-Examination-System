import { QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { useEffect, useState } from 'react'
import { RouterProvider } from 'react-router'
import { ToastProvider, TooltipProvider, triggerAppToast } from '@/components/ui'
import { createAppQueryClient } from '@/lib/query/client'
import { ThemeProvider } from '@/lib/theme/theme'
import { ErrorBoundary } from './ErrorBoundary'
import { router } from './router'

function GlobalConnectivityMonitor() {
  useEffect(() => {
    let wasOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false

    const handleOffline = () => {
      wasOffline = true
      triggerAppToast({
        id: 'oes-network-status',
        title: 'Network connection lost',
        description: 'Changes will queue locally when supported until you reconnect.',
        tone: 'warning',
        duration: 7000,
      })
    }

    const handleOnline = () => {
      if (!wasOffline) return
      wasOffline = false
      triggerAppToast({
        id: 'oes-network-status',
        title: 'Connection restored',
        description: 'Back online. Queued updates can now synchronize.',
        tone: 'success',
        duration: 4000,
      })
    }

    const handleSessionExpired = () => {
      triggerAppToast({
        id: 'oes-session-expired',
        title: 'Session expired',
        description: 'Your sign-in session ended. Please authenticate again.',
        tone: 'warning',
        duration: 6000,
      })
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    window.addEventListener('oes:session-expired', handleSessionExpired)
    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('oes:session-expired', handleSessionExpired)
    }
  }, [])

  return null
}

export function App() {
  const [queryClient] = useState(() => createAppQueryClient())

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <MotionConfig reducedMotion="user">
          <QueryClientProvider client={queryClient}>
            <TooltipProvider>
              <ToastProvider>
                <GlobalConnectivityMonitor />
                <RouterProvider router={router} />
              </ToastProvider>
            </TooltipProvider>
          </QueryClientProvider>
        </MotionConfig>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
