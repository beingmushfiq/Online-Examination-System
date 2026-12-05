import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui'
import { StudentAttemptRunnerPage } from './StudentAttemptRunnerPage'

const META = { request_id: 'req-resilience', server_time: '2026-12-05T00:00:00Z' }

let answerSaveAttempts = 0
let submitCalls = 0
let failNextSaveWithNetwork = false

const server = setupServer(
  http.get('http://localhost:8000/sanctum/csrf-cookie', () => new HttpResponse(null, { status: 204 })),
  http.get('http://localhost:8000/api/v1/student/attempts/:id', () =>
    HttpResponse.json({
      success: true,
      message: 'OK',
      data: {
        attempt: {
          id: '01ATTPER000000000000000001',
          exam_id: '01EXAM00000000000000000001',
          exam_title: 'Resilience Drills Exam',
          attempt_number: 1,
          status: 'in_progress',
          started_at: '2026-12-05T00:00:00Z',
          expires_at: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
          submitted_at: null,
          finalized_at: null,
          negative_marking_enabled: false,
          total_marks: '2.00',
          lease_token: null,
          lease_conflict: false,
          lease_expires_at: null,
          result_id: null,
          questions: [
            {
              id: '01AQ0000000000000000000001',
              position: 1,
              question_text: 'What keeps concurrent DB writes consistent?',
              marks: '2.00',
              negative_marks: '0.00',
              options: [
                { key: 'A', text: 'Pessimistic row locking' },
                { key: 'B', text: 'Client timers' },
                { key: 'C', text: 'Inline scripts' },
                { key: 'D', text: 'Open CORS' },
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
      data: { lease_token: 'lease-res-1', lease_expires_at: new Date(Date.now() + 60_000).toISOString() },
      meta: META,
    }),
  ),
  http.put('http://localhost:8000/api/v1/student/attempts/:id/answers/:qId', async ({ request }) => {
    answerSaveAttempts++
    if (failNextSaveWithNetwork) {
      failNextSaveWithNetwork = false
      return HttpResponse.error()
    }
    const body = (await request.json()) as { selected_option: string | null; base_revision: number }
    return HttpResponse.json({
      success: true,
      message: 'Saved.',
      data: {
        question_id: '01AQ0000000000000000000001',
        selected_option: body.selected_option,
        revision: body.base_revision + 1,
        answered_at: '2026-12-05T00:01:00Z',
      },
      meta: META,
    })
  }),
  http.post('http://localhost:8000/api/v1/student/attempts/:id/submit', async () => {
    submitCalls++
    await new Promise((resolve) => setTimeout(resolve, 40))
    return HttpResponse.json({
      success: true,
      message: 'Submitted.',
      data: { result: { id: '01RES000000000000000000001', visibility: 'released' } },
      meta: META,
    })
  }),
)

beforeAll(() => server.listen())
afterEach(() => {
  server.resetHandlers()
  window.sessionStorage.clear()
  answerSaveAttempts = 0
  submitCalls = 0
  failNextSaveWithNetwork = false
  vi.restoreAllMocks()
})
afterAll(() => server.close())

function renderRunner() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/student/attempts/01ATTPER000000000000000001']}>
          <Routes>
            <Route path="/student/attempts/:attemptId" element={<StudentAttemptRunnerPage />} />
            <Route path="/student/results/:resultId" element={<div>Submitted Result View</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('Exam Runner Phase 5 Resilience', () => {
  it('queues offline edits when navigator is offline and flushes automatically on reconnect', async () => {
    const user = userEvent.setup()
    const onlineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)

    renderRunner()
    expect(await screen.findByText('What keeps concurrent DB writes consistent?')).toBeInTheDocument()

    // Drop offline and trigger offline event
    onlineSpy.mockReturnValue(false)
    act(() => {
      fireEvent(window, new Event('offline'))
    })

    expect(await screen.findByText(/Connection interrupted — working offline/i)).toBeInTheDocument()

    // Select option offline -> should queue rather than calling server
    await user.click(screen.getByRole('radio', { name: /Pessimistic row locking/i }))
    expect(answerSaveAttempts).toBe(0)
    expect(await screen.findByText(/1 queued offline/i)).toBeInTheDocument()

    // Reconnect and dispatch online event -> pending queue flushes
    onlineSpy.mockReturnValue(true)
    act(() => {
      fireEvent(window, new Event('online'))
    })

    await waitFor(() => {
      expect(answerSaveAttempts).toBe(1)
    })
    expect(await screen.findByText(/· Saved/)).toBeInTheDocument()
  })

  it('locks active runner immediately when peer tab broadcasts TAKEOVER on BroadcastChannel', async () => {
    const channelSpy: Array<(ev: MessageEvent) => void> = []
    class MockBroadcastChannel {
      name: string
      onmessage: ((ev: MessageEvent) => void) | null = null
      constructor(name: string) {
        this.name = name
        setTimeout(() => {
          if (this.onmessage) channelSpy.push(this.onmessage)
        }, 0)
      }
      postMessage() {}
      close() {}
    }
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel)

    renderRunner()
    expect(await screen.findByText('What keeps concurrent DB writes consistent?')).toBeInTheDocument()

    await waitFor(() => expect(channelSpy.length).toBeGreaterThan(0))

    act(() => {
      channelSpy[0]?.({ data: { type: 'TAKEOVER', tabId: 'peer-tab-99' } } as MessageEvent)
    })

    expect(await screen.findByText('Active session open in another window')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Take Over Session' })).toBeInTheDocument()
  })

  it('guards against duplicate rapid submit clicks', async () => {
    const user = userEvent.setup()
    renderRunner()
    expect(await screen.findByText('What keeps concurrent DB writes consistent?')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Submit' }))
    const confirmBtn = await screen.findByRole('button', { name: 'Confirm Final Submit' })

    await user.dblClick(confirmBtn)
    expect(await screen.findByText('Submitted Result View')).toBeInTheDocument()
    expect(submitCalls).toBe(1)
  })
})
