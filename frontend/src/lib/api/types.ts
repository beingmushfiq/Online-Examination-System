export type UserRole = 'student' | 'admin'
export type AccountStatus = 'pending_verification' | 'active' | 'suspended' | 'deactivated'

export interface ApiMeta {
  request_id: string | null
  server_time: string
  retry_after?: number
  pagination?: {
    current_page: number
    per_page: number
    total: number
    last_page: number
  }
}

export interface ApiEnvelope<T> {
  success: true
  message: string
  data: T
  meta: ApiMeta
}

export interface ApiErrorEnvelope {
  success: false
  message: string
  code: string
  errors?: Record<string, string[]>
  meta?: ApiMeta
}

export interface UserProfile {
  id: string
  student_id?: string | null
  name: string
  email: string
  phone?: string | null
  department?: string | null
  batch?: string | null
  avatar_url?: string | null
  role: UserRole
  status: AccountStatus
  mfa_enabled: boolean
  mfa_required: boolean
  mfa_enrollment_required: boolean
  mfa_recovery_codes_remaining: number
  sudo_active: boolean
  sudo_expires_at: string | null
  display_timezone: string
  last_login_at: string | null
  created_at: string
}

export interface LoginPayload {
  mfa_required: boolean
  user: UserProfile | null
}

export interface MfaEnrollPayload {
  secret: string
  otpauth_uri: string
  qr_svg: string
}

export interface MfaConfirmPayload {
  recovery_codes: string[]
  user: UserProfile
}

export interface SessionInfo {
  id: string
  is_current: boolean
  ip_prefix: string | null
  user_agent: string | null
  last_active_at: string
}
