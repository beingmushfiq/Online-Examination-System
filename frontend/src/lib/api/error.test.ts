import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'
import { normalizeApiError } from './error'

function makeAxiosError(status: number, data?: unknown, headers?: Record<string, string>) {
  return new AxiosError(
    'Request failed',
    'ERR_BAD_REQUEST',
    undefined,
    undefined,
    {
      status,
      statusText: 'Error',
      headers: headers ?? {},
      config: { headers: new AxiosHeaders() },
      data,
    },
  )
}

describe('normalizeApiError', () => {
  it('maps 422 validation errors and preserves field errors and request id', () => {
    const err = normalizeApiError(
      makeAxiosError(422, {
        success: false,
        message: 'Validation failed.',
        code: 'VALIDATION_FAILED',
        errors: { email: ['Already taken.'] },
        meta: { request_id: 'req-123', server_time: '2026-12-05T00:00:00Z' },
      }),
    )

    expect(err.kind).toBe('validation')
    expect(err.code).toBe('VALIDATION_FAILED')
    expect(err.fieldErrors.email).toEqual(['Already taken.'])
    expect(err.requestId).toBe('req-123')
  })

  it('never leaks raw 500 error messages to end users', () => {
    const err = normalizeApiError(
      makeAxiosError(500, {
        success: false,
        message: 'SQLSTATE[HY000] internal database error',
        code: 'SERVER_ERROR',
      }),
    )

    expect(err.kind).toBe('server_error')
    expect(err.message).not.toContain('SQLSTATE')
  })

  it('extracts Retry-After on 429 rate limit responses', () => {
    const err = normalizeApiError(
      makeAxiosError(429, { message: 'Slow down', code: 'RATE_LIMITED' }, { 'retry-after': '60' }),
    )
    expect(err.kind).toBe('rate_limited')
    expect(err.retryAfter).toBe(60)
  })

  it('classifies network disconnection and timeout cleanly', () => {
    const netErr = normalizeApiError(new AxiosError('Network Error', 'ERR_NETWORK'))
    expect(netErr.kind).toBe('network')

    const timeoutErr = normalizeApiError(new AxiosError('Timeout', 'ECONNABORTED'))
    expect(timeoutErr.kind).toBe('timeout')
  })
})
