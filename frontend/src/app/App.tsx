import { QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { useState } from 'react'
import { RouterProvider } from 'react-router'
import { ToastProvider, TooltipProvider } from '@/components/ui'
import { createAppQueryClient } from '@/lib/query/client'
import { ThemeProvider } from '@/lib/theme/theme'
import { ErrorBoundary } from './ErrorBoundary'
import { router } from './router'

export function App() {
  const [queryClient] = useState(() => createAppQueryClient())

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <MotionConfig reducedMotion="user">
          <QueryClientProvider client={queryClient}>
            <TooltipProvider>
              <ToastProvider>
                <RouterProvider router={router} />
              </ToastProvider>
            </TooltipProvider>
          </QueryClientProvider>
        </MotionConfig>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
