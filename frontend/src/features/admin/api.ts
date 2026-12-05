import { apiClient, apiDelete, apiGet, apiPost, apiPut } from '@/lib/api/client'
import type { ApiMeta } from '@/lib/api/types'

export type Difficulty = 'easy' | 'medium' | 'hard'
export type QuestionStatus = 'draft' | 'active' | 'archived'
export type ExamStatus = 'draft' | 'published' | 'closed' | 'archived'
export type ResultReleasePolicy = 'immediate' | 'after_exam_closes' | 'manual'
export type ResultVisibility = 'pending_release' | 'released' | 'withheld'

export interface AdminCategory {
  id: string
  name: string
  slug: string
  description: string | null
  questions_count?: number
  created_at: string
}

export interface AdminQuestion {
  id: string
  category: { id: string; name: string } | null
  question_text: string
  option_a: string
  option_b: string
  option_c: string
  option_d: string
  correct_answer: 'A' | 'B' | 'C' | 'D'
  explanation: string | null
  difficulty: Difficulty
  status: QuestionStatus
  created_at: string
  updated_at: string
}

export interface AdminExamVersionQuestion {
  id: string
  question_id: string | null
  sort_order: number
  marks: string
  negative_marks: string
  question_text: string | null
  difficulty: Difficulty | null
  category_name: string | null
}

export interface AdminExamVersion {
  id: string
  version_number: number
  status: 'draft' | 'published' | 'superseded'
  title: string
  description: string | null
  instructions: string | null
  duration_minutes: number
  total_marks: string
  pass_marks: string
  shuffle_questions: boolean
  shuffle_options: boolean
  negative_marking_enabled: boolean
  score_floor_zero: boolean
  result_release_policy: ResultReleasePolicy
  show_score_after_submission: boolean
  show_correct_answers: boolean
  published_at: string | null
  questions?: AdminExamVersionQuestion[]
}

export interface AdminExam {
  id: string
  slug: string
  status: ExamStatus
  availability_state: string
  available_from: string | null
  available_until: string | null
  hard_cutoff: boolean
  max_attempts: number
  closed_at: string | null
  archived_at: string | null
  attempts_count?: number
  current_version: AdminExamVersion | null
  versions?: AdminExamVersion[]
  created_at: string
}

export interface AdminResult {
  id: string
  attempt_id: string | null
  attempt_number: number | null
  attempt_status: string | null
  finalization_reason: string | null
  student: { id: string; name: string; email: string; status: string } | null
  exam: { id: string; slug: string; title: string | null; version_number: number | null } | null
  score: string
  total_marks: string
  percentage: string
  passed: boolean
  correct_count: number
  incorrect_count: number
  unanswered_count: number
  visibility: ResultVisibility
  visibility_reason: string | null
  submitted_at: string
  released_at: string | null
}

export interface AdminResultBreakdownItem {
  position: number
  question_text: string
  correct_answer: string
  selected_option: string | null
  is_correct: boolean
  marks_awarded: string
  marks: string
}

export interface AdminStudentSummary {
  id: string
  name: string
  email: string
  status: 'pending_verification' | 'active' | 'suspended' | 'deactivated'
  status_reason: string | null
  attempts_count: number
  results_count: number
  last_login_at: string | null
  created_at: string
}

export interface AdminAccountSummary {
  id: string
  name: string
  email: string
  status: string
  mfa_enabled: boolean
  last_login_at: string | null
  created_at: string
}

export interface AdminAuditEntry {
  id: string
  action: string
  outcome: 'success' | 'failure' | 'denied'
  actor_id?: string | null
  actor_name: string
  actor_role?: string | null
  target_type: string | null
  target_id: string | null
  reason?: string | null
  request_id?: string | null
  ip_prefix?: string | null
  created_at: string
}

export interface AdminDashboardPayload {
  metrics: {
    total_students: number
    published_exams: number
    total_questions: number
    total_attempts: number
  }
  participation: Array<{ exam_id: string; title: string; attempts_count: number }>
  score_distribution: Array<{ band: string; count: number }>
  recent_results: AdminResult[]
  recent_activity: AdminAuditEntry[]
}

export interface CsvImportReport {
  dry_run: boolean
  total_rows: number
  valid_count: number
  error_count: number
  duplicate_count: number
  imported_count: number
  errors: Array<{ row: number; message: string }>
  preview: Array<{ row: number; category: string; question_text: string; difficulty: string; status: string }>
}

export interface ExamReportItem {
  position: number
  question_text: string
  difficulty: Difficulty
  marks: string
  total_responses: number
  correct_count: number
  incorrect_count: number
  unanswered_count: number
  correct_rate: number | null
  discrimination_index: number | null
  option_distribution: Record<'A' | 'B' | 'C' | 'D', number>
}

export interface ExamAnalyticsReport {
  exam: {
    id: string
    title: string
    status: ExamStatus
    version_number: number | null
    total_marks: string
    pass_marks: string
  }
  summary: {
    total_results: number
    passed_count: number
    pass_rate: number | null
    avg_score: number | null
    max_score: number | null
    min_score: number | null
    avg_percentage: number | null
    median_percentage: number | null
  }
  items: ExamReportItem[]
}

export interface AdminOperationsPayload {
  health: {
    database_ok: boolean
    database_latency_ms: number | null
    redis_ok: boolean
  }
  queues: {
    pending_jobs: number
    failed_jobs: number
    active_attempts: number
    overdue_attempts: number
    pending_due_results: number
  }
  settings: {
    app_env: string
    app_timezone: string
    default_display_timezone: string
    session_lifetime_minutes: number
    queue_connection: string
    cache_store: string
    admin_mfa_enforced: boolean
    sudo_ttl_minutes: number
  }
}

export interface PaginatedResult<T> {
  items: T[]
  pagination: NonNullable<ApiMeta['pagination']>
}

async function downloadCsv(url: string, params: Record<string, unknown>, filename: string): Promise<void> {
  const res = await apiClient.get<Blob>(url, { params, responseType: 'blob' })
  const blobUrl = window.URL.createObjectURL(res.data)
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(blobUrl)
}

export const adminApi = {
  dashboard: async (): Promise<AdminDashboardPayload> => {
    const res = await apiGet<AdminDashboardPayload>('/admin/dashboard')
    return res.data
  },

  listCategories: async (): Promise<AdminCategory[]> => {
    const res = await apiGet<{ categories: AdminCategory[] }>('/admin/categories')
    return res.data.categories
  },

  createCategory: async (payload: { name: string; description?: string }): Promise<AdminCategory> => {
    const res = await apiPost<{ category: AdminCategory }>('/admin/categories', payload)
    return res.data.category
  },

  updateCategory: async (id: string, payload: { name?: string; description?: string | null }): Promise<AdminCategory> => {
    const res = await apiPut<{ category: AdminCategory }>(`/admin/categories/${id}`, payload)
    return res.data.category
  },

  deleteCategory: async (id: string): Promise<void> => {
    await apiDelete(`/admin/categories/${id}`)
  },

  listQuestions: async (params: {
    page?: number
    search?: string
    category_id?: string
    difficulty?: string
    status?: string
    per_page?: number
  }): Promise<PaginatedResult<AdminQuestion>> => {
    const res = await apiGet<{ questions: AdminQuestion[] }>('/admin/questions', params)
    return {
      items: res.data.questions,
      pagination: res.meta.pagination ?? { current_page: 1, per_page: 15, total: res.data.questions.length, last_page: 1 },
    }
  },

  createQuestion: async (payload: {
    category_id: string
    question_text: string
    option_a: string
    option_b: string
    option_c: string
    option_d: string
    correct_answer: 'A' | 'B' | 'C' | 'D'
    explanation?: string | null
    difficulty: Difficulty
    status?: 'draft' | 'active'
  }): Promise<AdminQuestion> => {
    const res = await apiPost<{ question: AdminQuestion }>('/admin/questions', payload)
    return res.data.question
  },

  updateQuestion: async (id: string, payload: Partial<{
    category_id: string
    question_text: string
    option_a: string
    option_b: string
    option_c: string
    option_d: string
    correct_answer: 'A' | 'B' | 'C' | 'D'
    explanation: string | null
    difficulty: Difficulty
    status: QuestionStatus
  }>): Promise<AdminQuestion> => {
    const res = await apiPut<{ question: AdminQuestion }>(`/admin/questions/${id}`, payload)
    return res.data.question
  },

  archiveQuestion: async (id: string): Promise<AdminQuestion> => {
    const res = await apiPost<{ question: AdminQuestion }>(`/admin/questions/${id}/archive`)
    return res.data.question
  },

  restoreQuestion: async (id: string): Promise<AdminQuestion> => {
    const res = await apiPost<{ question: AdminQuestion }>(`/admin/questions/${id}/restore`)
    return res.data.question
  },

  deleteQuestion: async (id: string): Promise<void> => {
    await apiDelete(`/admin/questions/${id}`)
  },

  importQuestionsCsv: async (csv: string, dryRun: boolean): Promise<CsvImportReport> => {
    const res = await apiPost<CsvImportReport>('/admin/questions/import', { csv, dry_run: dryRun })
    return res.data
  },

  exportQuestionsCsv: async (params: {
    search?: string
    category_id?: string
    difficulty?: string
    status?: string
  }): Promise<void> => {
    await downloadCsv('/admin/questions/export', params, 'question-bank.csv')
  },

  listExams: async (params: { page?: number; search?: string; status?: string }): Promise<PaginatedResult<AdminExam>> => {
    const res = await apiGet<{ exams: AdminExam[] }>('/admin/exams', params)
    return {
      items: res.data.exams,
      pagination: res.meta.pagination ?? { current_page: 1, per_page: 15, total: res.data.exams.length, last_page: 1 },
    }
  },

  getExam: async (id: string): Promise<AdminExam> => {
    const res = await apiGet<{ exam: AdminExam }>(`/admin/exams/${id}`)
    return res.data.exam
  },

  createExam: async (payload: Record<string, unknown>): Promise<AdminExam> => {
    const res = await apiPost<{ exam: AdminExam }>('/admin/exams', payload)
    return res.data.exam
  },

  updateExamOperational: async (id: string, payload: {
    available_from: string | null
    available_until: string | null
    hard_cutoff: boolean
    max_attempts: number
  }): Promise<AdminExam> => {
    const res = await apiPut<{ exam: AdminExam }>(`/admin/exams/${id}`, payload)
    return res.data.exam
  },

  getExamDraft: async (id: string): Promise<AdminExamVersion> => {
    const res = await apiGet<{ draft: AdminExamVersion }>(`/admin/exams/${id}/draft`)
    return res.data.draft
  },

  updateExamDraft: async (id: string, payload: Record<string, unknown>): Promise<AdminExamVersion> => {
    const res = await apiPut<{ draft: AdminExamVersion }>(`/admin/exams/${id}/draft`, payload)
    return res.data.draft
  },

  publishExam: async (id: string): Promise<AdminExam> => {
    const res = await apiPost<{ exam: AdminExam }>(`/admin/exams/${id}/publish`)
    return res.data.exam
  },

  closeExam: async (id: string): Promise<AdminExam> => {
    const res = await apiPost<{ exam: AdminExam }>(`/admin/exams/${id}/close`)
    return res.data.exam
  },

  reopenExam: async (id: string): Promise<AdminExam> => {
    const res = await apiPost<{ exam: AdminExam }>(`/admin/exams/${id}/reopen`)
    return res.data.exam
  },

  archiveExam: async (id: string): Promise<AdminExam> => {
    const res = await apiPost<{ exam: AdminExam }>(`/admin/exams/${id}/archive`)
    return res.data.exam
  },

  listResults: async (params: {
    page?: number
    search?: string
    exam_id?: string
    visibility?: string
    date_from?: string
    date_to?: string
  }): Promise<PaginatedResult<AdminResult>> => {
    const res = await apiGet<{ results: AdminResult[] }>('/admin/results', params)
    return {
      items: res.data.results,
      pagination: res.meta.pagination ?? { current_page: 1, per_page: 15, total: res.data.results.length, last_page: 1 },
    }
  },

  getResult: async (id: string): Promise<{ result: AdminResult; breakdown: AdminResultBreakdownItem[] }> => {
    const res = await apiGet<{ result: AdminResult; breakdown: AdminResultBreakdownItem[] }>(`/admin/results/${id}`)
    return res.data
  },

  releaseResult: async (id: string, reason: string): Promise<AdminResult> => {
    const res = await apiPost<{ result: AdminResult }>(`/admin/results/${id}/release`, { reason })
    return res.data.result
  },

  withholdResult: async (id: string, reason: string): Promise<AdminResult> => {
    const res = await apiPost<{ result: AdminResult }>(`/admin/results/${id}/withhold`, { reason })
    return res.data.result
  },

  exportResultsCsv: async (params: { search?: string; exam_id?: string; visibility?: string }): Promise<void> => {
    await downloadCsv('/admin/results/export', params, 'student-results.csv')
  },

  getExamReport: async (examId: string): Promise<ExamAnalyticsReport> => {
    const res = await apiGet<ExamAnalyticsReport>(`/admin/reports/exams/${examId}`)
    return res.data
  },

  getOperations: async (): Promise<AdminOperationsPayload> => {
    const res = await apiGet<AdminOperationsPayload>('/admin/ops')
    return res.data
  },

  reconcileOverdue: async (): Promise<{ reconciled_count: number }> => {
    const res = await apiPost<{ reconciled_count: number }>('/admin/ops/reconcile-overdue')
    return res.data
  },

  releaseDueResults: async (): Promise<{ released_count: number }> => {
    const res = await apiPost<{ released_count: number }>('/admin/ops/release-due-results')
    return res.data
  },

  listStudents: async (params: { page?: number; search?: string; status?: string }): Promise<PaginatedResult<AdminStudentSummary>> => {
    const res = await apiGet<{ students: AdminStudentSummary[] }>('/admin/students', params)
    return {
      items: res.data.students,
      pagination: res.meta.pagination ?? { current_page: 1, per_page: 15, total: res.data.students.length, last_page: 1 },
    }
  },

  suspendStudent: async (id: string, reason: string): Promise<void> => {
    await apiPost(`/admin/students/${id}/suspend`, { reason })
  },

  reactivateStudent: async (id: string, reason: string): Promise<void> => {
    await apiPost(`/admin/students/${id}/reactivate`, { reason })
  },

  deactivateStudent: async (id: string, reason: string): Promise<void> => {
    await apiPost(`/admin/students/${id}/deactivate`, { reason })
  },

  listAdmins: async (): Promise<AdminAccountSummary[]> => {
    const res = await apiGet<{ admins: AdminAccountSummary[] }>('/admin/admins')
    return res.data.admins
  },

  createAdmin: async (payload: {
    name: string
    email: string
    password: string
    password_confirmation: string
  }): Promise<void> => {
    await apiPost('/admin/admins', payload)
  },

  listAuditLogs: async (params: { page?: number; action?: string; outcome?: string }): Promise<PaginatedResult<AdminAuditEntry>> => {
    const res = await apiGet<{ audit_logs: AdminAuditEntry[] }>('/admin/audit-logs', params)
    return {
      items: res.data.audit_logs,
      pagination: res.meta.pagination ?? { current_page: 1, per_page: 25, total: res.data.audit_logs.length, last_page: 1 },
    }
  },
}
