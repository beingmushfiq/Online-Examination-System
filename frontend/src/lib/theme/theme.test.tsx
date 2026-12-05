import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  THEME_STORAGE_KEY,
  ThemePreferenceSelector,
  ThemeProvider,
  ThemeToggle,
  applyStoredTheme,
} from './theme'
import { resolveRouteTitle } from '@/app/RouteTitleSync'

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

describe('theme management', () => {
  beforeEach(() => {
    window.localStorage.clear()
    delete document.documentElement.dataset.theme
    document.documentElement.style.colorScheme = ''
    document.head.innerHTML = '<meta name="theme-color" content="#F7F8F6" />'
    mockMatchMedia(false)
  })

  it('defaults to light-first editorial theme when storage is empty', () => {
    const mode = applyStoredTheme()
    expect(mode).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('toggles between light and dark, updates meta theme-color, and persists preference', () => {
    const { unmount } = render(
      <ThemeProvider>
        <ThemeToggle showLabel />
      </ThemeProvider>,
    )

    const toggle = screen.getByRole('button', { name: /switch to dark theme/i })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(document.documentElement.dataset.theme).toBe('light')

    fireEvent.click(toggle)
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#11151C')
    expect(screen.getByRole('button', { name: /switch to light theme/i })).toHaveAttribute('aria-pressed', 'true')

    unmount()

    render(
      <ThemeProvider>
        <ThemeToggle showLabel />
      </ThemeProvider>,
    )
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.getByRole('button', { name: /switch to light theme/i })).toHaveAttribute('aria-pressed', 'true')
  })

  it('resolves system preference dynamically via matchMedia', () => {
    mockMatchMedia(true)

    render(
      <ThemeProvider>
        <ThemePreferenceSelector />
      </ThemeProvider>,
    )

    fireEvent.click(screen.getByRole('radio', { name: /system/i }))
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#11151C')
  })

  it('invokes circular View Transitions API starting from toggle button center when supported', () => {
    const animateSpy = vi.fn()
    document.documentElement.animate = animateSpy
    const startViewTransition = vi.fn((cb: () => void) => {
      cb()
      return {
        ready: Promise.resolve(),
        finished: Promise.resolve(),
      }
    })
    Object.defineProperty(document, 'startViewTransition', {
      value: startViewTransition,
      configurable: true,
    })

    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: /switch to dark theme/i }))
    expect(startViewTransition).toHaveBeenCalledTimes(1)
    expect(document.documentElement.dataset.theme).toBe('dark')
    delete (document as { startViewTransition?: unknown }).startViewTransition
  })

  it('resolves clean per-route SEO document titles', () => {
    expect(resolveRouteTitle('/')).toContain('Online Examination System')
    expect(resolveRouteTitle('/login')).toBe('Sign In — Online Examination System')
    expect(resolveRouteTitle('/student/attempts/01TEST')).toBe(
      'Active Examination — Student Portal · OES',
    )
    expect(resolveRouteTitle('/admin/questions')).toBe('Question Bank — Admin Studio · OES')
  })
})
