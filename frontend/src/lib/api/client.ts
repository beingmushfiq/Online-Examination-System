import axios from 'axios'
import { normalizeApiError } from './error'
import type { ApiEnvelope } from './types'

const rawBaseUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8000'
export const API_ORIGIN = rawBaseUrl.replace(/\/+$/, '')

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

let csrfBootstrapped = false

export async function ensureCsrfCookie(force = false): Promise<void> {
  if (csrfBootstrapped && !force) {
    return
  }
  await axios.get(`${API_ORIGIN}/sanctum/csrf-cookie`, {
    withCredentials: true,
    timeout: 10000,
  })
  csrfBootstrapped = true
}

export function resetCsrfState(): void {
  csrfBootstrapped = false
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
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

export async function apiGet<T>(url: string, params?: Record<string, unknown>): Promise<ApiEnvelope<T>> {
  const res = await apiClient.get<ApiEnvelope<T>>(url, { params })
  return res.data
}

export async function apiPost<T, B = unknown>(
  url: string,
  body?: B,
  headers?: Record<string, string>,
): Promise<ApiEnvelope<T>> {
  await ensureCsrfCookie()
  const res = await apiClient.post<ApiEnvelope<T>>(url, body, headers ? { headers } : undefined)
  return res.data
}

export async function apiPut<T, B = unknown>(
  url: string,
  body?: B,
  headers?: Record<string, string>,
): Promise<ApiEnvelope<T>> {
  await ensureCsrfCookie()
  const res = await apiClient.put<ApiEnvelope<T>>(url, body, headers ? { headers } : undefined)
  return res.data
}

export async function apiDelete<T>(url: string): Promise<ApiEnvelope<T>> {
  await ensureCsrfCookie()
  const res = await apiClient.delete<ApiEnvelope<T>>(url)
  return res.data
}
