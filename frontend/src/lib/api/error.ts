import axios from 'axios'
import type { ApiErrorEnvelope } from './types'

export type ErrorKind =
  | 'bad_request'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'csrf_mismatch'
  | 'validation'
  | 'rate_limited'
  | 'server_error'
  | 'service_unavailable'
  | 'timeout'
  | 'network'
  | 'unknown'

export class ApiError extends Error {
  public readonly status: number
  public readonly code: string
  public readonly kind: ErrorKind
  public readonly fieldErrors: Record<string, string[]>
  public readonly requestId: string | null
  public readonly retryAfter: number | null

  constructor(params: {
    message: string
    status: number
    code: string
    kind: ErrorKind
    fieldErrors?: Record<string, string[]>
    requestId?: string | null
    retryAfter?: number | null
  }) {
    super(params.message)
    this.name = 'ApiError'
    this.status = params.status
    this.code = params.code
    this.kind = params.kind
    this.fieldErrors = params.fieldErrors ?? {}
    this.requestId = params.requestId ?? null
    this.retryAfter = params.retryAfter ?? null
  }
}

export function statusToKind(status: number): ErrorKind {
  switch (status) {
    case 400:
      return 'bad_request'
    case 401:
      return 'unauthenticated'
    case 403:
      return 'forbidden'
    case 404:
      return 'not_found'
    case 409:
      return 'conflict'
    case 419:
      return 'csrf_mismatch'
    case 422:
      return 'validation'
    case 429:
      return 'rate_limited'
    case 503:
      return 'service_unavailable'
    default:
      return status >= 500 ? 'server_error' : 'unknown'
  }
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error
  }

  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return new ApiError({
        message: 'The request timed out. Please check your connection and try again.',
        status: 0,
        code: 'NETWORK_TIMEOUT',
        kind: 'timeout',
      })
    }

    if (!error.response) {
      return new ApiError({
        message: 'Unable to reach the server. Please verify your internet connection.',
        status: 0,
        code: 'NETWORK_ERROR',
        kind: 'network',
      })
    }

    const status = error.response.status
    const body = error.response.data as Partial<ApiErrorEnvelope> | undefined
    const retryHeader = error.response.headers?.['retry-after']
    const retryAfter =
      typeof body?.meta?.retry_after === 'number'
        ? body.meta.retry_after
        : retryHeader
          ? Number.parseInt(String(retryHeader), 10)
          : null

    const requestId =
      body?.meta?.request_id ??
      (typeof error.response.headers?.['x-request-id'] === 'string'
        ? error.response.headers['x-request-id']
        : null)

    const fallbackMessages: Record<ErrorKind, string> = {
      bad_request: 'The request could not be processed.',
      unauthenticated: 'Please sign in to continue.',
      forbidden: 'You do not have permission to perform this action.',
      not_found: 'The requested record could not be found.',
      conflict: 'This record changed while you were working. Please refresh and try again.',
      csrf_mismatch: 'Your session security token expired. Please try again.',
      validation: 'Please review the highlighted fields and try again.',
      rate_limited: 'Too many requests. Please wait a moment and try again.',
      server_error: 'Something went wrong on our end. Please try again shortly.',
      service_unavailable: 'The service is temporarily unavailable. Please try again shortly.',
      timeout: 'The request timed out.',
      network: 'Connection lost.',
      unknown: 'An unexpected error occurred.',
    }

    const kind = statusToKind(status)
    const safeMessage =
      status < 500 && typeof body?.message === 'string' && body.message.trim().length > 0
        ? body.message
        : fallbackMessages[kind]

    return new ApiError({
      message: safeMessage,
      status,
      code: typeof body?.code === 'string' ? body.code : kind.toUpperCase(),
      kind,
      fieldErrors: body?.errors ?? {},
      requestId,
      retryAfter: Number.isFinite(retryAfter) ? retryAfter : null,
    })
  }

  return new ApiError({
    message: 'An unexpected error occurred.',
    status: 0,
    code: 'UNKNOWN_CLIENT_ERROR',
    kind: 'unknown',
  })
}
