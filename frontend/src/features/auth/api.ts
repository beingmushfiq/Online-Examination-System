import { apiDelete, apiGet, apiPost, apiPut, resetCsrfState } from '@/lib/api/client'
import type {
  LoginPayload,
  MfaConfirmPayload,
  MfaEnrollPayload,
  SessionInfo,
  UserProfile,
} from '@/lib/api/types'

export const authApi = {
  me: async (signal?: AbortSignal): Promise<UserProfile> => {
    const res = await apiGet<{ user: UserProfile }>('/me', undefined, { signal })
    return res.data.user
  },

  register: async (payload: {
    name: string
    email: string
    student_id?: string
    phone?: string
    department?: string
    batch?: string
    password: string
    password_confirmation: string
  }): Promise<{ user: UserProfile | null; verification_required?: boolean; message: string }> => {
    const res = await apiPost<{ user: UserProfile | null; verification_required?: boolean }>('/auth/register', payload)
    return {
      user: res.data.user,
      verification_required: res.data.verification_required,
      message: res.message,
    }
  },

  login: async (payload: {
    email: string
    password: string
    remember?: boolean
  }): Promise<LoginPayload> => {
    const res = await apiPost<LoginPayload>('/auth/login', payload)
    return res.data
  },

  mfaChallenge: async (payload: { code?: string; recovery_code?: string }): Promise<UserProfile> => {
    const res = await apiPost<{ user: UserProfile }>('/auth/mfa/challenge', payload)
    return res.data.user
  },

  logout: async (): Promise<void> => {
    await apiPost('/auth/logout')
    resetCsrfState()
  },

  forgotPassword: async (email: string): Promise<string> => {
    const res = await apiPost<null>('/auth/forgot-password', { email })
    return res.message
  },

  resetPassword: async (payload: {
    token: string
    email: string
    password: string
    password_confirmation: string
  }): Promise<string> => {
    const res = await apiPost<null>('/auth/reset-password', payload)
    return res.message
  },

  updateProfile: async (payload: {
    name: string
    phone?: string | null
    department?: string | null
    batch?: string | null
  }): Promise<UserProfile> => {
    const res = await apiPut<{ user: UserProfile }>('/me/profile', payload)
    return res.data.user
  },

  uploadAvatar: async (file: File): Promise<UserProfile> => {
    const formData = new FormData()
    formData.append('avatar', file)
    const res = await apiPost<{ user: UserProfile }>('/me/avatar', formData)
    return res.data.user
  },

  deleteAvatar: async (): Promise<UserProfile> => {
    const res = await apiDelete<{ user: UserProfile }>('/me/avatar')
    return res.data.user
  },

  updatePassword: async (payload: {
    current_password: string
    password: string
    password_confirmation: string
  }): Promise<string> => {
    const res = await apiPut<null>('/me/password', payload)
    return res.message
  },

  confirmAccess: async (payload: {
    password: string
    totp_code?: string
  }): Promise<{ sudo_active: boolean; sudo_expires_at: string | null }> => {
    const res = await apiPost<{ sudo_active: boolean; sudo_expires_at: string | null }>(
      '/me/confirm-access',
      payload,
    )
    return res.data
  },

  enrollMfa: async (): Promise<MfaEnrollPayload> => {
    const res = await apiPost<MfaEnrollPayload>('/me/mfa/enroll')
    return res.data
  },

  confirmMfa: async (code: string): Promise<MfaConfirmPayload> => {
    const res = await apiPost<MfaConfirmPayload>('/me/mfa/confirm', { code })
    return res.data
  },

  regenerateRecoveryCodes: async (): Promise<string[]> => {
    const res = await apiPost<{ recovery_codes: string[] }>('/me/mfa/recovery-codes')
    return res.data.recovery_codes
  },

  disableMfa: async (): Promise<UserProfile> => {
    const res = await apiDelete<{ user: UserProfile }>('/me/mfa')
    return res.data.user
  },

  listSessions: async (signal?: AbortSignal): Promise<SessionInfo[]> => {
    const res = await apiGet<{ sessions: SessionInfo[] }>('/me/sessions', undefined, { signal })
    return res.data.sessions
  },

  revokeSession: async (sessionId: string): Promise<void> => {
    await apiDelete(`/me/sessions/${encodeURIComponent(sessionId)}`)
  },
}
