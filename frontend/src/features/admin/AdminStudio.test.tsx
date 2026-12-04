import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { ToastProvider } from '@/components/ui'
import { AdminDashboardPage } from './AdminDashboardPage'
import { ExamBuilderPage } from './ExamBuilderPage'
import { QuestionBankPage } from './QuestionBankPage'
import { ResultsPage } from './ResultsPage'

const META = { request_id: 'req-admin-test', server_time: '2026-12-05T00:00:00Z' }

const ADMIN_USER = {
  id: '01ADMIN0000000000000000001',
  name: 'Dr. Mahmud Hassan',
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

let sudoConfirmed = false
let releaseRetrySucceeded = false
let createdQuestionPayload: Record<string, unknown> | null = null
let publishedExamCalled = false

const server = setupServer(
  http.get('http://localhost:8000/sanctum/csrf-cookie', () => new HttpResponse(null, { status: 204 })),
  http.get('http://localhost:8000/api/v1/me', () =>
    HttpResponse.json({
      success: true,
      message: 'User retrieved.',
      data: { user: { ...ADMIN_USER, sudo_active: sudoConfirmed } },
      meta: META,
    }),
  ),
  http.get('http://localhost:8000/api/v1/admin/dashboard', () =>
    HttpResponse.json({
      success: true,
      message: 'Dashboard retrieved.',
      data: {
        metrics: {
          total_students: 12,
          published_exams: 3,
          total_questions: 45,
          total_attempts: 0,
        },
        participation: [],
        score_distribution: [
          { band: '0–19%', count: 0 },
          { band: '20–39%', count: 0 },
          { band: '40–59%', count: 0 },
          { band: '60–79%', count: 0 },
          { band: '80–100%', count: 0 },
        ],
        recent_results: [],
        recent_activity: [],
      },
      meta: META,
    }),
  ),
  http.get('http://localhost:8000/api/v1/admin/categories', () =>
    HttpResponse.json({
      success: true,
      message: 'Categories retrieved.',
      data: {
        categories: [
          {
            id: '01CAT000000000000000000001',
            name: 'Algorithms',
            slug: 'algorithms',
            description: 'Core algorithms',
            questions_count: 1,
            created_at: '2026-12-05T00:00:00Z',
          },
        ],
      },
      meta: META,
    }),
  ),
  http.get('http://localhost:8000/api/v1/admin/questions', () =>
    HttpResponse.json({
      success: true,
      message: 'Questions retrieved.',
      data: {
        questions: [
          {
            id: '01Q00000000000000000000001',
            category: { id: '01CAT000000000000000000001', name: 'Algorithms' },
            question_text: 'What is the average time complexity of merge sort?',
            option_a: 'O(n log n)',
            option_b: 'O(n^2)',
            option_c: 'O(1)',
            option_d: 'O(n)',
            correct_answer: 'A',
            explanation: 'Divide and conquer yields O(n log n).',
            difficulty: 'medium',
            status: 'active',
            created_at: '2026-12-05T00:00:00Z',
            updated_at: '2026-12-05T00:00:00Z',
          },
        ],
      },
      meta: {
        ...META,
        pagination: { current_page: 1, per_page: 15, total: 1, last_page: 1 },
      },
    }),
  ),
  http.post('http://localhost:8000/api/v1/admin/questions', async ({ request }) => {
    createdQuestionPayload = (await request.json()) as Record<string, unknown>
    return HttpResponse.json(
      {
        success: true,
        message: 'Question created.',
        data: {
          question: {
            id: '01Q00000000000000000000002',
            category: { id: '01CAT000000000000000000001', name: 'Algorithms' },
            ...createdQuestionPayload,
            created_at: '2026-12-05T00:00:00Z',
            updated_at: '2026-12-05T00:00:00Z',
          },
        },
        meta: META,
      },
      { status: 201 },
    )
  }),
  http.get('http://localhost:8000/api/v1/admin/exams', () =>
    HttpResponse.json({
      success: true,
      message: 'Exams retrieved.',
      data: { exams: [] },
      meta: { ...META, pagination: { current_page: 1, per_page: 15, total: 0, last_page: 1 } },
    }),
  ),
  http.post('http://localhost:8000/api/v1/admin/exams', () =>
    HttpResponse.json(
      {
        success: true,
        message: 'Created.',
        data: {
          exam: {
            id: '01EXAM00000000000000000001',
            slug: 'algorithms-midterm',
            status: 'draft',
            availability_state: 'draft',
            available_from: null,
            available_until: null,
            hard_cutoff: false,
            max_attempts: 1,
            closed_at: null,
            archived_at: null,
            current_version: null,
            created_at: '2026-12-05T00:00:00Z',
          },
        },
        meta: META,
      },
      { status: 201 },
    ),
  ),
  http.post('http://localhost:8000/api/v1/admin/exams/:id/publish', () => {
    publishedExamCalled = true
    return HttpResponse.json({
      success: true,
      message: 'Published.',
      data: {
        exam: {
          id: '01EXAM00000000000000000001',
          slug: 'algorithms-midterm',
          status: 'published',
          availability_state: 'open',
          available_from: null,
          available_until: null,
          hard_cutoff: false,
          max_attempts: 1,
          closed_at: null,
          archived_at: null,
          current_version: null,
          created_at: '2026-12-05T00:00:00Z',
        },
      },
      meta: META,
    })
  }),
  http.get('http://localhost:8000/api/v1/admin/results', () =>
    HttpResponse.json({
      success: true,
      message: 'Results retrieved.',
      data: {
        results: [
          {
            id: '01RES000000000000000000001',
            attempt_id: '01ATT000000000000000000001',
            attempt_number: 1,
            attempt_status: 'submitted',
            finalization_reason: 'manual_submit',
            student: { id: '01STU1', name: 'Amina Rahman', email: 'student@oes.local', status: 'active' },
            exam: { id: '01EXAM1', slug: 'algo', title: 'Algorithms Quiz', version_number: 1 },
            score: '8.00',
            total_marks: '10.00',
            percentage: '80.00',
            passed: true,
            correct_count: 4,
            incorrect_count: 1,
            unanswered_count: 0,
            visibility: 'pending_release',
            visibility_reason: null,
            submitted_at: '2026-12-05T01:00:00Z',
            released_at: null,
          },
        ],
      },
      meta: { ...META, pagination: { current_page: 1, per_page: 15, total: 1, last_page: 1 } },
    }),
  ),
  http.post('http://localhost:8000/api/v1/admin/results/:id/release', () => {
    if (!sudoConfirmed) {
      return HttpResponse.json(
        {
          success: false,
          message: 'Sudo confirmation required.',
          code: 'SUDO_REQUIRED',
          meta: META,
        },
        { status: 403 },
      )
    }
    releaseRetrySucceeded = true
    return HttpResponse.json({
      success: true,
      message: 'Released.',
      data: {
        result: {
          id: '01RES000000000000000000001',
          visibility: 'released',
        },
      },
      meta: META,
    })
  }),
  http.post('http://localhost:8000/api/v1/me/confirm-access', () => {
    sudoConfirmed = true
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
  sudoConfirmed = false
  releaseRetrySucceeded = false
  createdQuestionPayload = null
  publishedExamCalled = false
})
afterAll(() => server.close())

function renderAdminPage(ui: ReactElement, initialPath = '/admin') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/admin" element={ui} />
            <Route path="/admin/questions" element={ui} />
            <Route path="/admin/exams" element={<div>Exams List Route</div>} />
            <Route path="/admin/exams/new" element={ui} />
            <Route path="/admin/results" element={ui} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('Admin Studio Phase 3 Integration', () => {
  it('renders live DB metrics and honest empty chart states on AdminDashboardPage', async () => {
    renderAdminPage(<AdminDashboardPage />, '/admin')

    expect(await screen.findByText('Registered Students')).toBeInTheDocument()
    expect(screen.getByText('12')).toBeInTheDocument()
    expect(screen.getByText('45')).toBeInTheDocument()
    expect(screen.getByText('No examination attempts yet')).toBeInTheDocument()
    expect(screen.getByText('No evaluated results yet')).toBeInTheDocument()
  })

  it('validates and creates a question via QuestionBankPage', async () => {
    const user = userEvent.setup()
    renderAdminPage(<QuestionBankPage />, '/admin/questions')

    expect(await screen.findByText(/average time complexity of merge sort/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /New Question/i }))
    await user.click(screen.getByRole('button', { name: 'Create Question' }))

    expect(await screen.findByText(/Question prompt must be at least 5 characters/i)).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Question Prompt/i), 'Which traversal visits root before children?')
    await user.type(screen.getByLabelText(/^Option A/i), 'Preorder')
    await user.type(screen.getByLabelText(/^Option B/i), 'Inorder')
    await user.type(screen.getByLabelText(/^Option C/i), 'Postorder')
    await user.type(screen.getByLabelText(/^Option D/i), 'Level order')
    await user.click(screen.getByRole('button', { name: 'Create Question' }))

    await waitFor(() => {
      expect(createdQuestionPayload).not.toBeNull()
      expect(createdQuestionPayload?.question_text).toBe('Which traversal visits root before children?')
    })
  })

  it('walks through the 5-step ExamBuilderPage and publishes an examination', async () => {
    const user = userEvent.setup()
    renderAdminPage(<ExamBuilderPage />, '/admin/exams/new')

    await user.type(screen.getByLabelText(/Examination Title/i), 'Algorithms Midterm')
    await user.click(screen.getByRole('button', { name: /Next Step/i }))

    expect(await screen.findByText(/average time complexity of merge sort/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await user.click(screen.getByRole('button', { name: /Next Step/i }))
    expect(screen.getByText(/Computed Total: 2 marks/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Next Step/i }))
    await user.click(screen.getByRole('button', { name: /Next Step/i }))

    const publishButton = screen.getByRole('button', { name: 'Publish Examination' })
    expect(publishButton).toBeEnabled()
    await user.click(publishButton)

    await waitFor(() => {
      expect(publishedExamCalled).toBe(true)
    })
    expect(await screen.findByText('Exams List Route')).toBeInTheDocument()
  })

  it('prompts SudoModal when releasing a result receives SUDO_REQUIRED and retries automatically', async () => {
    const user = userEvent.setup()
    renderAdminPage(<ResultsPage />, '/admin/results')

    expect(await screen.findByText('Amina Rahman')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Release' }))

    await user.type(screen.getByLabelText(/Governance Reason/i), 'Moderation passed')
    await user.click(screen.getByRole('button', { name: 'Confirm Release' }))

    expect(await screen.findByText('Confirm your identity')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/^Password/i), 'AdminPass123!')
    await user.click(screen.getByRole('button', { name: 'Confirm access' }))

    await waitFor(() => {
      expect(sudoConfirmed).toBe(true)
      expect(releaseRetrySucceeded).toBe(true)
    })
  })
})
