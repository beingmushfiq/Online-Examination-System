export const queryKeys = {
  auth: {
    me: ['auth', 'me'] as const,
    sessions: ['auth', 'sessions'] as const,
    mfa: ['auth', 'mfa'] as const,
  },
  student: {
    dashboard: ['student', 'dashboard'] as const,
    exams: (filters?: Record<string, unknown>) => ['student', 'exams', filters ?? {}] as const,
    results: (filters?: Record<string, unknown>) => ['student', 'results', filters ?? {}] as const,
  },
  admin: {
    dashboard: ['admin', 'dashboard'] as const,
    categories: ['admin', 'categories'] as const,
    questions: (filters?: Record<string, unknown>) => ['admin', 'questions', filters ?? {}] as const,
    exams: (filters?: Record<string, unknown>) => ['admin', 'exams', filters ?? {}] as const,
    exam: (id: string) => ['admin', 'exam', id] as const,
    examDraft: (id: string) => ['admin', 'exam', id, 'draft'] as const,
    results: (filters?: Record<string, unknown>) => ['admin', 'results', filters ?? {}] as const,
    result: (id: string) => ['admin', 'result', id] as const,
    examReport: (id: string) => ['admin', 'report', id] as const,
    students: (filters?: Record<string, unknown>) => ['admin', 'students', filters ?? {}] as const,
    student: (id: string) => ['admin', 'student', id] as const,
    admins: ['admin', 'admins'] as const,
    auditLogs: (filters?: Record<string, unknown>) => ['admin', 'audit-logs', filters ?? {}] as const,
  },
} as const
