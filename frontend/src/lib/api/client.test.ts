import axios, { AxiosError } from 'axios'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { adminApi } from '@/features/admin/api'
import { apiClient, apiGet, apiPost, createIdempotencyKey, resetCsrfState } from './client'
import { ApiError } from './error'

let capturedHeaders: Record<string, string | null> = {}

const server = setupServer(
  http.get('http://localhost:8000/sanctum/csrf-cookie', () => new HttpResponse(null, { status: 204 })),
  http.get('http://localhost:8000/api/v1/test-slow', async () => {
    await new Promise((resolve) => setTimeout(resolve, 200))
    return HttpResponse.json({
      success: true,
      message: 'ok',
      data: { ok: true },
      meta: { request_id: 'r1', server_time: '2026-12-06T00:00:00Z' },
    })
  }),
  http.post('http://localhost:8000/api/v1/test-idempotent', ({ request }) => {
    capturedHeaders = {
      idempotency: request.headers.get('idempotency-key'),
    }
    return HttpResponse.json({
      success: true,
      message: 'Created',
      data: { ok: true },
      meta: { request_id: 'r2', server_time: '2026-12-06T00:00:00Z' },
    })
  }),
  http.get('http://localhost:8000/api/v1/test-blob-error', () =>
    HttpResponse.json(
      {
        success: false,
        message: 'Date filter format is invalid.',
        code: 'VALIDATION_FAILED',
        errors: { date_from: ['The date from field must match the format Y-m-d.'] },
        meta: { request_id: 'req-blob-422', server_time: '2026-12-06T00:00:00Z' },
      },
      { status: 422 },
    ),
  ),
  http.post('http://localhost:8000/api/v1/admin/questions/import', ({ request }) => {
    capturedHeaders = {
      idempotency: request.headers.get('idempotency-key'),
    }
    return HttpResponse.json({
      success: true,
      message: 'CSV dry-run validation complete.',
      data: {
        dry_run: true,
        total_rows: 1,
        valid_count: 1,
        error_count: 0,
        duplicate_count: 0,
        imported_count: 0,
        errors: [],
        preview: [],
      },
      meta: { request_id: 'req-csv-1', server_time: '2026-12-06T00:00:00Z' },
    })
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetCsrfState()
  capturedHeaders = {}
})
afterAll(() => server.close())

describe('API client security & resilience', () => {
  it('preserves Axios cancellation when AbortSignal aborts', async () => {
    const controller = new AbortController()
    const promise = apiGet('/test-slow', undefined, { signal: controller.signal })
    controller.abort()

    await expect(promise).rejects.toSatisfy((err: unknown) => axios.isCancel(err))
  })

  it('attaches Idempotency-Key header on POST requests', async () => {
    const key = createIdempotencyKey()
    await apiPost('/test-idempotent', { hello: 'world' }, { idempotencyKey: key })

    expect(capturedHeaders.idempotency).toBe(key)
    expect(key.length).toBeGreaterThanOrEqual(16)
  })

  it('decodes JSON error payloads returned inside Blob responses', async () => {
    await expect(
      apiClient.get('/test-blob-error', {
        responseType: 'blob',
        adapter: async (config) => {
          const payload = new Blob(
            [
              JSON.stringify({
                success: false,
                message: 'Date filter format is invalid.',
                code: 'VALIDATION_FAILED',
                errors: { date_from: ['The date from field must match the format Y-m-d.'] },
                meta: { request_id: 'req-blob-422', server_time: '2026-12-06T00:00:00Z' },
              }),
            ],
            { type: 'application/json' },
          )
          throw new AxiosError('Validation error', 'ERR_BAD_REQUEST', config, undefined, {
            status: 422,
            statusText: 'Unprocessable Content',
            headers: { 'content-type': 'application/json' },
            config,
            data: payload,
          })
        },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof ApiError &&
        err.status === 422 &&
        err.code === 'VALIDATION_FAILED' &&
        err.message === 'Date filter format is invalid.' &&
        err.requestId === 'req-blob-422'
      )
    })
  })

  it('uploads CSV files as multipart/form-data with Idempotency-Key', async () => {
    const file = new File(
      ['category,question_text,option_a,option_b,option_c,option_d,correct_answer\nSec,"Q?",A,B,C,D,A'],
      'bank.csv',
      { type: 'text/csv' },
    )

    const originalAdapter = apiClient.defaults.adapter
    let recordedData: unknown = null
    let recordedContentType: unknown = undefined
    let recordedIdempotencyKey: unknown = undefined

    apiClient.defaults.adapter = async (config) => {
      recordedData = config.data
      recordedContentType = config.headers?.get?.('Content-Type')
      recordedIdempotencyKey = config.headers?.get?.('Idempotency-Key') ?? config.headers?.['Idempotency-Key']
      return {
        data: {
          success: true,
          message: 'CSV dry-run validation complete.',
          data: {
            dry_run: true,
            total_rows: 1,
            valid_count: 1,
            error_count: 0,
            duplicate_count: 0,
            imported_count: 0,
            errors: [],
            preview: [],
          },
          meta: { request_id: 'req-csv-1', server_time: '2026-12-06T00:00:00Z' },
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    }

    try {
      const report = await adminApi.importQuestionsCsv({ file, dryRun: true })
      expect(report.valid_count).toBe(1)
      expect(recordedData).toBeInstanceOf(FormData)
      expect(recordedContentType).not.toBe('application/json')
      expect(recordedIdempotencyKey).toBeTruthy()
    } finally {
      apiClient.defaults.adapter = originalAdapter
    }
  })
})
