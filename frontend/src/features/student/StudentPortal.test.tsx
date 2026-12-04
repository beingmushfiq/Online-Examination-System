import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { ToastProvider } from '@/components/ui'
import { StudentAttemptRunnerPage } from './StudentAttemptRunnerPage'
import { StudentDashboardPage } from './StudentDashboardPage'
import { StudentResultDetailPage } from './StudentResultDetailPage'

const META = { request_id: 'req-student-test', server_time: '2026-12-05T00:00:00Z' }

const STUDENT_USER = {
  id: '01STU000000000000000000001',
  name: 'Amina Rahman',
  email: 'student@oes.local',
  role: 'student',
  status: 'active',
  mfa_enabled: false,
  mfa_required: false,
  mfa_enrollment_required: false,
  mfa_recovery_codes_remaining: 0,
  sudo_active: false,
  sudo_expires_at: null,
  display_timezone: 'Asia/Dhaka',
  last_login_at: '2026-12-05T00:00:00Z',
  created_at: '2026-12-05T00:00:00Z',
}

let savedBody: Record<string, unknown> | null = null
let savedLeaseHeader: string | null = null

const server = setupServer(
  http.get('http://localhost:8000/sanctum/csrf-cookie', () => new HttpResponse(null, { status: 204 })),
  http.get('http://localhost:8000/api/v1/me', () =>
    HttpResponse.json({ success: true, message: 'OK', data: { user: STUDENT_USER }, meta: META }),
  ),
  http.get('http://localhost:8000/api/v1/student/dashboard', () =>
    HttpResponse.json({
      success: true,
      message: 'OK',
      data: {
        summary: {
          available_exams_count: 2,
          completed_attempts_count: 1,
          average_percentage: 85.5,
          passed_count: 1,
        },
        active_attempt: null,
        available_exams: [
          {
            id: '01EXAM00000000000000000001',
            slug: 'cse-midterm',
            title: 'CSE-301 Midterm',
            description: 'Systems fundamentals',
            instructions: null,
            duration_minutes: 30,
            question_count: 2,
            total_marks: '4.00',
            pass_marks: '2.00',
            negative_marking_enabled: false,
            result_release_policy: 'immediate',
            availability_state: 'available',
            can_start: true,
            available_from: null,
            available_until: null,
            hard_cutoff: false,
            max_attempts: 2,
            attempts_used: 0,
            attempts_remaining: 2,
            active_attempt_id: null,
          },
        ],
        upcoming_exams: [],
        recent_results: [],
      },
      meta: META,
    }),
  ),
  http.get('http://localhost:8000/api/v1/student/attempts/:id', () =>
    HttpResponse.json({
      success: true,
      message: 'OK',
      data: {
        attempt: {
          id: '01ATT000000000000000000001',
          exam_id: '01EXAM00000000000000000001',
          exam_title: 'CSE-301 Midterm',
          attempt_number: 1,
          status: 'in_progress',
          started_at: '2026-12-05T00:00:00Z',
          expires_at: new Date(Date.now() + 25 * 60 * 1000).toISOString(),
          submitted_at: null,
          finalized_at: null,
          negative_marking_enabled: false,
          total_marks: '4.00',
          lease_token: null,
          lease_conflict: false,
          lease_expires_at: null,
          result_id: null,
          questions: [
            {
              id: '01AQ0000000000000000000001',
              position: 1,
              question_text: 'What guarantees ACID durability?',
              marks: '2.00',
              negative_marks: '0.00',
              options: [
                { key: 'A', text: 'Write-ahead logging' },
                { key: 'B', text: 'In-memory cache only' },
                { key: 'C', text: 'Client cookies' },
                { key: 'D', text: 'DNS TTL' },
              ],
              selected_option: null,
              revision: 0,
              answered_at: null,
            },
            {
              id: '01AQ0000000000000000000002',
              position: 2,
              question_text: 'Which protocol is stateless?',
              marks: '2.00',
              negative_marks: '0.00',
              options: [
                { key: 'A', text: 'HTTP' },
                { key: 'B', text: 'TCP' },
                { key: 'C', text: 'FTP control channel' },
                { key: 'D', text: 'WebSocket' },
              ],
              selected_option: null,
              revision: 0,
              answered_at: null,
            },
          ],
        },
      },
      meta: { ...META, server_time: new Date().toISOString() },
    }),
  ),
  http.post('http://localhost:8000/api/v1/student/attempts/:id/lease', () =>
    HttpResponse.json({
      success: true,
      message: 'Lease acquired.',
      data: {
        lease_token: 'lease-token-xyz',
        lease_expires_at: new Date(Date.now() + 90_000).toISOString(),
      },
      meta: META,
    }),
  ),
  http.put('http://localhost:8000/api/v1/student/attempts/:id/answers/:qId', async ({ request }) => {
    savedBody = (await request.json()) as Record<string, unknown>
    savedLeaseHeader = request.headers.get('X-Attempt-Lease')
    return HttpResponse.json({
      success: true,
      message: 'Saved.',
      data: {
        question_id: '01AQ0000000000000000000001',
        selected_option: savedBody.selected_option,
        revision: Number(savedBody.base_revision ?? 0) + 1,
        answered_at: '2026-12-05T00:01:00Z',
      },
      meta: META,
    })
  }),
  http.post('http://localhost:8000/api/v1/student/attempts/:id/submit', () =>
    HttpResponse.json({
      success: true,
      message: 'Submitted.',
      data: {
        result: {
          id: '01RES000000000000000000001',
          visibility: 'released',
        },
      },
      meta: META,
    }),
  ),
  http.get('http://localhost:8000/api/v1/student/results/:id', ({ params }) => {
    if (params.id === 'pending-id') {
      return HttpResponse.json({
        success: true,
        message: 'OK',
        data: {
          result: {
            id: 'pending-id',
            attempt_id: '01ATT1',
            attempt_number: 1,
            attempt_status: 'submitted',
            exam_id: '01EX1',
            exam_title: 'Security Quiz',
            visibility: 'pending_release',
            submitted_at: '2026-12-05T00:00:00Z',
            released_at: null,
            score_visible: false,
            answer_keys_visible: false,
            score: null,
            total_marks: null,
            percentage: null,
            passed: null,
            correct_count: null,
            incorrect_count: null,
            unanswered_count: null,
          },
        },
        meta: META,
      })
    }
    return HttpResponse.json({
      success: true,
      message: 'OK',
      data: {
        result: {
          id: '01RES000000000000000000001',
          attempt_id: '01ATT1',
          attempt_number: 1,
          attempt_status: 'submitted',
          exam_id: '01EX1',
          exam_title: 'CSE-301 Midterm',
          visibility: 'released',
          submitted_at: '2026-12-05T00:05:00Z',
          released_at: '2026-12-05T00:05:00Z',
          score_visible: true,
          answer_keys_visible: false,
          score: '2.00',
          total_marks: '4.00',
          percentage: '50.00',
          passed: true,
          correct_count: 1,
          incorrect_count: 0,
          unanswered_count: 1,
          questions: [
            {
              position: 1,
              question_text: 'What guarantees ACID durability?',
              options: { A: 'Write-ahead logging', B: 'Cache', C: 'Cookies', D: 'DNS' },
              selected_option: 'A',
              is_correct: true,
              marks_awarded: '2.00',
              marks: '2.00',
            },
          ],
        },
      },
      meta: META,
    })
  }),
)

beforeAll(() => server.listen())
afterEach(() => {
  server.resetHandlers()
  savedBody = null
  savedLeaseHeader = null
})
afterAll(() => server.close())

function renderStudent(ui: ReactElement, initialPath: string, routePattern: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path={routePattern} element={ui} />
            <Route path="/student/results/:resultId" element={<div>Redirected Result Transcript</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('Student Portal Phase 4 Integration', () => {
  it('renders live StudentDashboardPage summary metrics and available exam links', async () => {
    renderStudent(<StudentDashboardPage />, '/student', '/student')

    expect(await screen.findByText('CSE-301 Midterm')).toBeInTheDocument()
    expect(screen.getByText('85.50%')).toBeInTheDocument()
    expect(screen.getByText('Available Exams')).toBeInTheDocument()
  })

  it('persists answers with lease and base_revision, navigates questions, and submits cleanly', async () => {
    const user = userEvent.setup()
    renderStudent(
      <StudentAttemptRunnerPage />,
      '/student/attempts/01ATT000000000000000000001',
      '/student/attempts/:attemptId',
    )

    expect(await screen.findByText('What guarantees ACID durability?')).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: /Write-ahead logging/i }))

    await waitFor(() => {
      expect(savedBody).toEqual({ selected_option: 'A', base_revision: 0 })
      expect(savedLeaseHeader).toBe('lease-token-xyz')
    })

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Which protocol is stateless?')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Review & Submit/i }))
    await user.click(screen.getByRole('button', { name: 'Confirm Final Submit' }))

    expect(await screen.findByText('Redirected Result Transcript')).toBeInTheDocument()
  })

  it('hides scores when pending release and renders score without answer keys when policy forbids keys', async () => {
    renderStudent(
      <StudentResultDetailPage />,
      '/student/results/pending-id',
      '/student/results/:resultId',
    )
    expect(await screen.findByText('Results Pending Release')).toBeInTheDocument()

    renderStudent(
      <StudentResultDetailPage />,
      '/student/results/01RES000000000000000000001',
      '/student/results/:resultId',
    )
    expect(await screen.findByText('50.00%')).toBeInTheDocument()
    expect(screen.getByText('Answer keys withheld by exam policy')).toBeInTheDocument()
  })
})
