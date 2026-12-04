import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api/error'

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (failureCount >= 2) {
            return false
          }
          if (error instanceof ApiError) {
            // Only retry transient network/5xx errors on idempotent GET queries.
            return error.kind === 'network' || error.kind === 'timeout' || error.status >= 500
          }
          return false
        },
        retryDelay: (attemptIndex) => {
          const base = Math.min(1000 * 2 ** attemptIndex, 8000)
          const jitter = Math.floor(Math.random() * 250)
          return base + jitter
        },
      },
      mutations: {
        // Never blindly retry state-changing mutations.
        retry: false,
      },
    },
  })
}
