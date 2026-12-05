import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api/error'
import type { UserProfile } from '@/lib/api/types'
import { queryKeys } from '@/lib/query/keys'
import { authApi } from './api'

export function useCurrentUser() {
  return useQuery<UserProfile | null, ApiError>({
    queryKey: queryKeys.auth.me,
    queryFn: async ({ signal }) => {
      try {
        return await authApi.me(signal)
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return null
        }
        throw err
      }
    },
    staleTime: 60_000,
    retry: (failureCount, err) => {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        return false
      }
      return failureCount < 1
    },
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => authApi.logout(),
    onSettled: () => {
      queryClient.setQueryData(queryKeys.auth.me, null)
      queryClient.clear()
    },
  })
}
