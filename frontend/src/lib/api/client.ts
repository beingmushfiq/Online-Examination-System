import axios from 'axios'
import { normalizeApiError } from './error'
import type { ApiEnvelope } from './types'

const rawBaseUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8000'
export const API_ORIGIN = rawBaseUrl.replace(/\/+$/, '')

export function resolveMediaUrl(path?: string | null): string | null {
  if (!path) return null
  if (/^https?:\/\//i.test(path) || path.startsWith('data:') || path.startsWith('blob:')) {
    return path
  }
  return path.startsWith('/') ? `${API_ORIGIN}${path}` : `${API_ORIGIN}/${path}`
}

export interface ApiRequestOptions {
  headers?: Record<string, string>
  signal?: AbortSignal
  idempotencyKey?: string
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`
}

function buildRequestHeaders(options?: ApiRequestOptions): Record<string, string> | undefined {
  const merged: Record<string, string> = {
    ...(options?.headers ?? {}),
  }
  if (options?.idempotencyKey) {
    merged['Idempotency-Key'] = options.idempotencyKey
  }
  return Object.keys(merged).length > 0 ? merged : undefined
}

export const apiClient = axios.create({
  baseURL: `${API_ORIGIN}/api/v1`,
  timeout: 15000,
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  if (typeof FormData !== 'undefined' && config.data instanceof FormData && config.headers) {
    config.headers.delete('Content-Type')
  }
  return config
})

let csrfBootstrapped = false

export async function ensureCsrfCookie(force = false, signal?: AbortSignal): Promise<void> {
  if (csrfBootstrapped && !force) {
    return
  }
  try {
    await axios.get(`${API_ORIGIN}/sanctum/csrf-cookie`, {
      withCredentials: true,
      timeout: 10000,
      signal,
    })
    csrfBootstrapped = true
  } catch (err: unknown) {
    if (axios.isCancel(err)) {
      throw err
    }
    throw normalizeApiError(err)
  }
}

export function resetCsrfState(): void {
  csrfBootstrapped = false
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error)
    }

    if (
      axios.isAxiosError(error) &&
      error.response &&
      typeof Blob !== 'undefined' &&
      error.response.data instanceof Blob
    ) {
      const contentType = String(
        error.response.headers?.['content-type'] ?? error.response.data.type ?? '',
      ).toLowerCase()
      if (contentType.includes('json') || error.response.data.size < 32_768) {
        try {
          const text = await error.response.data.text()
          error.response.data = JSON.parse(text) as unknown
        } catch {
          // Non-JSON blob error payload falls back to HTTP status normalization.
        }
      }
    }

    const normalized = normalizeApiError(error)
    if (normalized.kind === 'csrf_mismatch') {
      csrfBootstrapped = false
    }
    const reqUrl =
      typeof error === 'object' && error !== null && 'config' in error
        ? String((error as { config?: { url?: string } }).config?.url ?? '')
        : ''
    if (
      normalized.kind === 'unauthenticated' &&
      typeof window !== 'undefined' &&
      !reqUrl.includes('/me') &&
      !reqUrl.includes('/auth/')
    ) {
      window.dispatchEvent(new CustomEvent('oes:session-expired'))
    }
    return Promise.reject(normalized)
  },
)

export async function apiGet<T>(
  url: string,
  params?: Record<string, unknown>,
  options?: Pick<ApiRequestOptions, 'signal' | 'headers'>,
): Promise<ApiEnvelope<T>> {
  const res = await apiClient.get<ApiEnvelope<T>>(url, {
    params,
    signal: options?.signal,
    headers: options?.headers,
  })
  return res.data
}

export async function apiPost<T, B = unknown>(
  url: string,
  body?: B,
  options?: ApiRequestOptions,
): Promise<ApiEnvelope<T>> {
  await ensureCsrfCookie(false, options?.signal)
  const headers = buildRequestHeaders(options)
  const res = await apiClient.post<ApiEnvelope<T>>(url, body, {
    ...(headers ? { headers } : {}),
    signal: options?.signal,
  })
  return res.data
}

export async function apiPostForm<T>(
  url: string,
  formData: FormData,
  options?: ApiRequestOptions,
): Promise<ApiEnvelope<T>> {
  await ensureCsrfCookie(false, options?.signal)
  const headers = buildRequestHeaders(options)
  const res = await apiClient.post<ApiEnvelope<T>>(url, formData, {
    ...(headers ? { headers } : {}),
    signal: options?.signal,
  })
  return res.data
}

export async function apiPut<T, B = unknown>(
  url: string,
  body?: B,
  options?: ApiRequestOptions,
): Promise<ApiEnvelope<T>> {
  await ensureCsrfCookie(false, options?.signal)
  const headers = buildRequestHeaders(options)
  const res = await apiClient.put<ApiEnvelope<T>>(url, body, {
    ...(headers ? { headers } : {}),
    signal: options?.signal,
  })
  return res.data
}

export async function apiDelete<T>(
  url: string,
  options?: Pick<ApiRequestOptions, 'signal' | 'headers'>,
): Promise<ApiEnvelope<T>> {
  await ensureCsrfCookie(false, options?.signal)
  const res = await apiClient.delete<ApiEnvelope<T>>(url, {
    headers: options?.headers,
    signal: options?.signal,
  })
  return res.data
}
