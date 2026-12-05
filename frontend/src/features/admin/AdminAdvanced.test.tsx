import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { ToastProvider } from '@/components/ui'
import { ExamAnalyticsPage } from './ExamAnalyticsPage'
import { OperationsPage } from './OperationsPage'
import { QuestionBankPage } from './QuestionBankPage'

const META = { request_id: 'req-phase6-test', server_time: '2026-12-05T00:00:00Z' }

const ADMIN_USER = {
  id: '01ADMIN0000000000000000001',
  name: 'Dr. System Admin',
  email: 'admin@oes.local',
  role: 'admin',
  status: 'active',
  mfa_enabled: false,
  mfa_required: true,
  mfa_enrollment_required: false,
  mfa_recovery_codes_remaining: 4,
  sudo_active: false,
  sudo_expires_at: null,
  display_timezone: 'UTC',
  last_login_at: '2026-12-05T00:00:00Z',
  created_at: '2026-12-05T00:00:00Z',
}

let sudoVerified = false
let commitCalled = false
let sweepCalledAfterSudo = false

const server = setupServer(
  http.get('http://localhost:8000/sanctum/csrf-cookie', () => new HttpResponse(null, { status: 204 })),
  http.get('http://localhost:8000/api/v1/me', () =>
    HttpResponse.json({
      success: true,
      message: 'OK',
      data: { user: { ...ADMIN_USER, sudo_active: sudoVerified } },
      meta: META,
    }),
  ),
  http.get('http://localhost:8000/api/v1/admin/categories', () =>
    HttpResponse.json({ success: true, message: 'OK', data: { categories: [] }, meta: META }),
  ),
  http.get('http://localhost:8000/api/v1/admin/questions', () =>
    HttpResponse.json({
      success: true,
      message: 'OK',
      data: { questions: [] },
      meta: { ...META, pagination: { current_page: 1, per_page: 15, total: 0, last_page: 1 } },
    }),
  ),
  http.post('http://localhost:8000/api/v1/admin/questions/import', async ({ request }) => {
    const body = (await request.json()) as { dry_run: boolean }
    if (!body.dry_run) {
      commitCalled = true
      return HttpResponse.json(
        {
          success: true,
          message: 'Imported.',
          data: {
            dry_run: false,
            total_rows: 1,
            valid_count: 1,
            error_count: 0,
            duplicate_count: 0,
            imported_count: 1,
            errors: [],
            preview: [],
          },
          meta: META,
        },
        { status: 201 },
      )
    }
    return HttpResponse.json({
      success: true,
      message: 'Dry run done.',
      data: {
        dry_run: true,
        total_rows: 1,
        valid_count: 1,
        error_count: 0,
        duplicate_count: 0,
        imported_count: 0,
        errors: [],
        preview: [
          {
            row: 2,
            category: 'Systems',
            question_text: 'Sample imported question?',
            difficulty: 'medium',
            status: 'active',
          },
        ],
      },
      meta: META,
    })
  }),
  http.get('http://localhost:8000/api/v1/admin/reports/exams/:id', () =>
    HttpResponse.json({
      success: true,
      message: 'Report loaded.',
      data: {
        exam: {
          id: '01EX1',
          title: 'Systems Exam',
          status: 'published',
          version_number: 1,
          total_marks: '4.00',
          pass_marks: '2.00',
        },
        summary: {
          total_results: 4,
          passed_count: 3,
          pass_rate: 75,
          avg_score: 3,
          max_score: 4,
          min_score: 1,
          avg_percentage: 75,
          median_percentage: 75,
        },
        items: [
          {
            position: 1,
            question_text: 'Which lock prevents lost updates?',
            difficulty: 'medium',
            marks: '2.00',
            total_responses: 4,
            correct_count: 3,
            incorrect_count: 1,
            unanswered_count: 0,
            correct_rate: 75,
            discrimination_index: 1,
            option_distribution: { A: 3, B: 1, C: 0, D: 0 },
          },
        ],
      },
      meta: META,
    }),
  ),
  http.get('http://localhost:8000/api/v1/admin/ops', () =>
    HttpResponse.json({
      success: true,
      message: 'OK',
      data: {
        health: { database_ok: true, database_latency_ms: 1.4, redis_ok: true },
        queues: {
          pending_jobs: 2,
          failed_jobs: 0,
          active_attempts: 1,
          overdue_attempts: 1,
          pending_due_results: 0,
        },
        settings: {
          app_env: 'testing',
          app_timezone: 'UTC',
          default_display_timezone: 'Asia/Dhaka',
          session_lifetime_minutes: 120,
          queue_connection: 'database',
          cache_store: 'redis',
          admin_mfa_enforced: true,
          sudo_ttl_minutes: 15,
        },
      },
      meta: META,
    }),
  ),
  http.post('http://localhost:8000/api/v1/admin/ops/reconcile-overdue', () => {
    if (!sudoVerified) {
      return HttpResponse.json(
        { success: false, message: 'Sudo required.', code: 'SUDO_REQUIRED', meta: META },
        { status: 403 },
      )
    }
    sweepCalledAfterSudo = true
    return HttpResponse.json({
      success: true,
      message: 'Reconciled.',
      data: { reconciled_count: 1 },
      meta: META,
    })
  }),
  http.post('http://localhost:8000/api/v1/me/confirm-access', () => {
    sudoVerified = true
    return HttpResponse.json({
      success: true,
      message: 'Confirmed.',
      data: { sudo_expires_at: '2026-12-05T02:00:00Z' },
      meta: META,
    })
  }),
)

beforeAll(() => server.listen())
afterEach(() => {
  server.resetHandlers()
  sudoVerified = false
  commitCalled = false
  sweepCalledAfterSudo = false
})
afterAll(() => server.close())

function renderPage(ui: ReactElement, initialPath: string, routePattern: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path={routePattern} element={ui} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('Admin Studio Phase 6 Advanced Integration', () => {
  it('validates CSV with Dry Run and commits valid question batch', async () => {
    const user = userEvent.setup()
    renderPage(<QuestionBankPage />, '/admin/questions', '/admin/questions')

    await user.click(await screen.findByRole('button', { name: 'Import CSV' }))
    await user.click(screen.getByRole('button', { name: 'Load Sample CSV' }))
    await user.click(screen.getByRole('button', { name: 'Validate (Dry Run)' }))

    expect(await screen.findByText('Valid: 1')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Commit Import' }))

    await waitFor(() => expect(commitCalled).toBe(true))
  })

  it('renders ExamAnalyticsPage psychometric stats and distractor breakdown', async () => {
    renderPage(<ExamAnalyticsPage />, '/admin/exams/01EX1/analytics', '/admin/exams/:examId/analytics')

    expect(await screen.findByText('Systems Exam — Analytics')).toBeInTheDocument()
    expect(screen.getByText('Which lock prevents lost updates?')).toBeInTheDocument()
    expect(screen.getByText('A:3 · B:1 · C:0 · D:0')).toBeInTheDocument()
  })

  it('prompts SudoModal when triggering Operations sweep and retries automatically', async () => {
    const user = userEvent.setup()
    renderPage(<OperationsPage />, '/admin/ops', '/admin/ops')

    expect(await screen.findByText('MySQL Healthy')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Run Sweep' }))

    expect(await screen.findByText('Confirm your identity')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/^Password/i), 'AdminPass123!')
    await user.click(screen.getByRole('button', { name: 'Confirm access' }))

    await waitFor(() => expect(sweepCalledAfterSudo).toBe(true))
  })
})
