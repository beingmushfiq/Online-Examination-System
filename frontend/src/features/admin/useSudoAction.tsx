import { useCallback, useRef, useState } from 'react'
import { SudoModal } from '@/features/auth/SudoModal'
import { useCurrentUser } from '@/features/auth/useAuth'
import { ApiError } from '@/lib/api/error'

/**
 * Wraps sensitive admin actions so a 403 SUDO_REQUIRED response opens SudoModal
 * and automatically replays the pending callback once sudo verification succeeds.
 */
export function useSudoAction() {
  const { data: user } = useCurrentUser()
  const [sudoOpen, setSudoOpen] = useState(false)
  const pendingActionRef = useRef<(() => Promise<void>) | null>(null)

  const runWithSudo = useCallback(async (action: () => Promise<void>): Promise<boolean> => {
    try {
      await action()
      return true
    } catch (err: unknown) {
      if (err instanceof ApiError && err.code === 'SUDO_REQUIRED') {
        pendingActionRef.current = action
        setSudoOpen(true)
        return false
      }
      throw err
    }
  }, [])

  const handleConfirmed = useCallback(() => {
    const pending = pendingActionRef.current
    pendingActionRef.current = null
    if (pending) {
      void pending()
    }
  }, [])

  const sudoModal = (
    <SudoModal
      open={sudoOpen}
      onOpenChange={setSudoOpen}
      requireTotp={Boolean(user?.mfa_enabled)}
      onConfirmed={handleConfirmed}
    />
  )

  return { runWithSudo, sudoModal }
}
