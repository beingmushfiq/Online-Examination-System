import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { ToastProvider } from '@/components/ui'
import { LoginPage } from './LoginPage'

const server = setupServer(
  http.get('http://localhost:8000/sanctum/csrf-cookie', () => new HttpResponse(null, { status: 204 })),
  http.post('http://localhost:8000/api/v1/auth/login', async ({ request }) => {
    const body = (await request.json()) as { email: string; password: string }
    if (body.email === 'bad@example.com') {
      return HttpResponse.json(
        {
          success: false,
          message: 'The provided credentials are incorrect.',
          code: 'INVALID_CREDENTIALS',
          meta: { request_id: 'req-1', server_time: '2026-12-05T00:00:00Z' },
        },
        { status: 401 },
      )
    }
    return HttpResponse.json({
      success: true,
      message: 'Authenticated successfully.',
      data: {
        mfa_required: false,
        user: {
          id: '01TESTULID0000000000000001',
          name: 'Amina Rahman',
          email: body.email,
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
        },
      },
      meta: { request_id: 'req-2', server_time: '2026-12-05T00:00:00Z' },
    })
  }),
)

beforeAll(() => server.listen())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function renderLogin() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/student" element={<div>Student Workspace Landed</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('LoginPage', () => {
  it('shows server error message on invalid credentials', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.type(screen.getByLabelText(/Email address/i), 'bad@example.com')
    await user.type(screen.getByLabelText(/Password/i), 'WrongPass123')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The provided credentials are incorrect.')
  })

  it('redirects student to /student after valid sign-in', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.type(screen.getByLabelText(/Email address/i), 'student@example.com')
    await user.type(screen.getByLabelText(/Password/i), 'StudentPass123')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Student Workspace Landed')).toBeInTheDocument()
  })
})
