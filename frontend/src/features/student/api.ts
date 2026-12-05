import { apiGet, apiPost, apiPut, createIdempotencyKey } from '@/lib/api/client'
import type { ApiMeta } from '@/lib/api/types'

export type AvailabilityState = 'available' | 'upcoming' | 'ended' | 'closed' | 'draft' | 'archived'
export type ResultVisibility = 'pending_release' | 'released' | 'withheld'

export interface StudentExam {
  id: string
  slug: string
  title: string
  description: string | null
  instructions: string | null
  duration_minutes: number
  question_count: number
  total_marks: string
  pass_marks: string
  negative_marking_enabled: boolean
  result_release_policy: 'immediate' | 'after_exam_closes' | 'manual' | null
  availability_state: AvailabilityState
  can_start: boolean
  available_from: string | null
  available_until: string | null
  hard_cutoff: boolean
  max_attempts: number
  attempts_used: number
  attempts_remaining: number
  active_attempt_id: string | null
}

export interface StudentAttemptOption {
  key: 'A' | 'B' | 'C' | 'D'
  text: string
}

export interface StudentAttemptQuestion {
  id: string
  position: number
  question_text: string
  marks: string
  negative_marks: string
  options: StudentAttemptOption[]
  selected_option: 'A' | 'B' | 'C' | 'D' | null
  revision: number
  answered_at: string | null
}

export interface StudentAttempt {
  id: string
  exam_id: string | null
  exam_title: string | null
  attempt_number: number
  status: string
  started_at: string
  expires_at: string
  submitted_at: string | null
  finalized_at: string | null
  negative_marking_enabled: boolean
  total_marks: string
  lease_token: string | null
  lease_conflict: boolean
  lease_expires_at: string | null
  questions: StudentAttemptQuestion[]
  result_id: string | null
}

export interface StudentResultQuestionReview {
  position: number
  question_text: string
  options: Record<'A' | 'B' | 'C' | 'D', string>
  selected_option: 'A' | 'B' | 'C' | 'D' | null
  is_correct: boolean
  marks_awarded: string
  marks: string
  correct_answer?: 'A' | 'B' | 'C' | 'D'
  explanation?: string | null
}

export interface StudentResult {
  id: string
  attempt_id: string | null
  attempt_number: number | null
  attempt_status: string | null
  exam_id: string
  exam_title: string
  visibility: ResultVisibility
  submitted_at: string
  released_at: string | null
  score_visible: boolean
  answer_keys_visible: boolean
  score: string | null
  total_marks: string | null
  percentage: string | null
  passed: boolean | null
  correct_count: number | null
  incorrect_count: number | null
  unanswered_count: number | null
  questions?: StudentResultQuestionReview[]
}

export interface StudentDashboardPayload {
  summary: {
    available_exams_count: number
    completed_attempts_count: number
    average_percentage: number | null
    passed_count: number
  }
  active_attempt: {
    id: string
    exam_id: string | null
    exam_title: string | null
    expires_at: string
  } | null
  available_exams: StudentExam[]
  upcoming_exams: StudentExam[]
  recent_results: StudentResult[]
}

export interface StudentNotification {
  id: string
  kind: string
  title: string
  message: string
  result_id: string | null
  read_at: string | null
  created_at: string | null
}

export interface PaginatedResult<T> {
  items: T[]
  pagination: NonNullable<ApiMeta['pagination']>
}

export const studentApi = {
  dashboard: async (signal?: AbortSignal): Promise<StudentDashboardPayload> => {
    const res = await apiGet<StudentDashboardPayload>('/student/dashboard', undefined, { signal })
    return res.data
  },

  listExams: async (
    params: {
      page?: number
      search?: string
      availability?: string
    },
    signal?: AbortSignal,
  ): Promise<PaginatedResult<StudentExam>> => {
    const res = await apiGet<{ exams: StudentExam[] }>('/student/exams', params, { signal })
    return {
      items: res.data.exams,
      pagination: res.meta.pagination ?? { current_page: 1, per_page: 12, total: res.data.exams.length, last_page: 1 },
    }
  },

  getExam: async (examId: string, signal?: AbortSignal): Promise<StudentExam> => {
    const res = await apiGet<{ exam: StudentExam }>(`/student/exams/${examId}`, undefined, { signal })
    return res.data.exam
  },

  startAttempt: async (
    examId: string,
    idempotencyKey?: string,
  ): Promise<{ attempt: StudentAttempt; serverTime: string }> => {
    const res = await apiPost<{ attempt: StudentAttempt }>(
      `/student/exams/${examId}/attempts`,
      undefined,
      { idempotencyKey: idempotencyKey ?? createIdempotencyKey() },
    )
    return { attempt: res.data.attempt, serverTime: res.meta.server_time }
  },

  getAttempt: async (
    attemptId: string,
    signal?: AbortSignal,
  ): Promise<{ attempt: StudentAttempt; serverTime: string }> => {
    const res = await apiGet<{ attempt: StudentAttempt }>(`/student/attempts/${attemptId}`, undefined, { signal })
    return { attempt: res.data.attempt, serverTime: res.meta.server_time }
  },

  acquireLease: async (
    attemptId: string,
    takeover = false,
  ): Promise<{ lease_token: string; lease_expires_at: string }> => {
    const res = await apiPost<{ lease_token: string; lease_expires_at: string }>(
      `/student/attempts/${attemptId}/lease`,
      { takeover },
    )
    return res.data
  },

  heartbeatLease: async (attemptId: string, leaseToken: string): Promise<void> => {
    await apiPut(`/student/attempts/${attemptId}/lease`, {}, { headers: { 'X-Attempt-Lease': leaseToken } })
  },

  saveAnswer: async (
    attemptId: string,
    questionId: string,
    payload: { selected_option: 'A' | 'B' | 'C' | 'D' | null; base_revision: number },
    leaseToken: string | null,
  ): Promise<{ question_id: string; selected_option: 'A' | 'B' | 'C' | 'D' | null; revision: number; answered_at: string | null }> => {
    const res = await apiPut<{
      question_id: string
      selected_option: 'A' | 'B' | 'C' | 'D' | null
      revision: number
      answered_at: string | null
    }>(
      `/student/attempts/${attemptId}/answers/${questionId}`,
      payload,
      leaseToken ? { headers: { 'X-Attempt-Lease': leaseToken } } : undefined,
    )
    return res.data
  },

  submitAttempt: async (
    attemptId: string,
    trigger: 'manual' | 'client_timer' = 'manual',
    leaseToken: string | null = null,
    idempotencyKey?: string,
  ): Promise<{ result: StudentResult }> => {
    const res = await apiPost<{ result: StudentResult }>(
      `/student/attempts/${attemptId}/submit`,
      { trigger },
      {
        ...(leaseToken ? { headers: { 'X-Attempt-Lease': leaseToken } } : {}),
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
      },
    )
    return res.data
  },

  listResults: async (
    params: { page?: number; search?: string },
    signal?: AbortSignal,
  ): Promise<PaginatedResult<StudentResult>> => {
    const res = await apiGet<{ results: StudentResult[] }>('/student/results', params, { signal })
    return {
      items: res.data.results,
      pagination: res.meta.pagination ?? { current_page: 1, per_page: 15, total: res.data.results.length, last_page: 1 },
    }
  },

  getResult: async (resultId: string, signal?: AbortSignal): Promise<StudentResult> => {
    const res = await apiGet<{ result: StudentResult }>(`/student/results/${resultId}`, undefined, { signal })
    return res.data.result
  },

  listNotifications: async (
    signal?: AbortSignal,
  ): Promise<{ notifications: StudentNotification[]; unread_count: number }> => {
    const res = await apiGet<{ notifications: StudentNotification[]; unread_count: number }>(
      '/student/notifications',
      undefined,
      { signal },
    )
    return res.data
  },

  markNotificationRead: async (notificationId: string): Promise<void> => {
    await apiPost(`/student/notifications/${notificationId}/read`)
  },

  markAllNotificationsRead: async (): Promise<void> => {
    await apiPost('/student/notifications/read-all')
  },
}
