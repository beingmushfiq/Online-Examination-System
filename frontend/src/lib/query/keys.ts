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
    status: ['admin', 'status'] as const,
  },
} as const
