import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { ToastProvider } from '@/components/ui'
import { AdminStudentDetailPage } from './AdminStudentDetailPage'

const META = { request_id: 'req-student-detail', server_time: '2026-12-06T00:00:00Z' }

let currentDetail = {
  student: {
    id: '01STU001',
    student_id: '2233081416',
    name: 'Khandaker Mostafizur Rahman',
    email: 'toufiq@gmail.com',
    phone: '+880 1711-000101',
    department: 'Computer Science & Engineering',
    batch: 'CSE-22',
    avatar_url: null,
    status: 'active' as const,
    status_reason: null,
    status_changed_at: null,
    status_changed_by: null,
    email_verified_at: null,
    last_login_at: '2026-12-06T00:00:00Z',
    created_at: '2026-12-01T00:00:00Z',
    active_sessions_count: 1,
  },
  stats: {
    total_attempts: 2,
    in_progress_attempts: 0,
    submitted_attempts: 2,
    voided_attempts: 0,
    total_results: 2,
    passed_count: 2,
    failed_count: 0,
    pass_rate: 100,
    average_percentage: 87.5,
    highest_percentage: 95,
  },
  attempts: [
    {
      id: '01ATT001',
      attempt_number: 1,
      status: 'submitted' as const,
      finalization_reason: 'manual',
      started_at: '2026-12-05T10:00:00Z',
      expires_at: '2026-12-05T11:00:00Z',
      submitted_at: '2026-12-05T10:45:00Z',
      void_reason: null,
      voided_at: null,
      exam: { id: '01EX001', slug: 'cs201', title: 'CS201 Midterm', version_number: 1 },
    },
  ],
  recent_results: [
    {
      id: '01RES001',
      attempt_id: '01ATT001',
      attempt_number: 1,
      attempt_status: 'submitted',
      finalization_reason: 'manual',
      student: {
        id: '01STU001',
        student_id: '2233081416',
        name: 'Khandaker Mostafizur Rahman',
        email: 'toufiq@gmail.com',
        avatar_url: null,
        status: 'active',
      },
      exam: { id: '01EX001', slug: 'cs201', title: 'CS201 Midterm', version_number: 1 },
      score: '19.00',
      total_marks: '20.00',
      percentage: '95.00',
      passed: true,
      correct_count: 19,
      incorrect_count: 1,
      unanswered_count: 0,
      visibility: 'released' as const,
      visibility_reason: null,
      submitted_at: '2026-12-05T10:45:00Z',
      released_at: '2026-12-05T10:45:00Z',
    },
  ],
  audit_logs: [
    {
      id: '01LOG001',
      action: 'auth.login.succeeded',
      outcome: 'success' as const,
      actor_id: '01STU001',
      actor_name: 'Khandaker Mostafizur Rahman',
      actor_role: 'student',
      target_type: 'user',
      target_id: '01STU001',
      reason: null,
      request_id: 'req-1',
      ip_prefix: '127.0.0.0',
      created_at: '2026-12-06T00:00:00Z',
    },
  ],
}

const server = setupServer(
  http.get('http://localhost:8000/sanctum/csrf-cookie', () => new HttpResponse(null, { status: 204 })),
  http.get('http://localhost:8000/api/v1/me', () =>
    HttpResponse.json({
      success: true,
      message: 'OK',
      data: {
        user: {
          id: '01ADM001',
          name: 'Super Admin',
          email: 'admin@gmail.com',
          role: 'admin',
          status: 'active',
          mfa_enabled: false,
          mfa_required: false,
          mfa_enrollment_required: false,
          mfa_recovery_codes_remaining: 0,
          sudo_active: true,
          sudo_expires_at: null,
          display_timezone: 'Asia/Dhaka',
          last_login_at: null,
          created_at: '2026-12-01T00:00:00Z',
        },
      },
      meta: META,
    }),
  ),
  http.get('http://localhost:8000/api/v1/admin/students/01STU001', () =>
    HttpResponse.json({
      success: true,
      message: 'OK',
      data: currentDetail,
      meta: META,
    }),
  ),
  http.put('http://localhost:8000/api/v1/admin/students/01STU001', async ({ request }) => {
    const body = (await request.json()) as { name: string; student_id?: string | null; batch?: string | null }
    currentDetail = {
      ...currentDetail,
      student: {
        ...currentDetail.student,
        name: body.name,
        student_id: body.student_id ?? currentDetail.student.student_id,
        batch: body.batch ?? currentDetail.student.batch,
      },
    }
    return HttpResponse.json({
      success: true,
      message: 'Updated',
      data: currentDetail,
      meta: META,
    })
  }),
)

beforeAll(() => server.listen())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

describe('AdminStudentDetailPage', () => {
  it('displays full student overview KPIs, tabs, and updates student profile details', async () => {
    const user = userEvent.setup()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/admin/users/students/01STU001']}>
            <Routes>
              <Route path="/admin/users/students/:studentId" element={<AdminStudentDetailPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('ID 2233081416')).toBeInTheDocument()
    expect(screen.getByText('100.00%')).toBeInTheDocument()
    expect(screen.getByText('87.50%')).toBeInTheDocument()
    expect(screen.getByText('CS201 Midterm')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /Attempts \(1\)/i }))
    expect(screen.getByText(/Attempt #1/i)).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /Security & Audit \(1\)/i }))
    expect(screen.getByText('auth.login.succeeded')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /Edit Profile/i }))
    const nameInput = screen.getByLabelText(/Full Name/i)
    await user.clear(nameInput)
    await user.type(nameInput, 'Khandaker Rahman Updated')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Khandaker Rahman Updated' })).toBeInTheDocument()
  })
})
