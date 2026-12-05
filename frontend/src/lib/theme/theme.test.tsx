import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { THEME_STORAGE_KEY, ThemeProvider, ThemeToggle, applyStoredTheme } from './theme'

describe('theme management', () => {
  beforeEach(() => {
    window.localStorage.clear()
    delete document.documentElement.dataset.theme
    document.documentElement.style.colorScheme = ''
  })

  it('defaults to light-first editorial theme when storage is empty', () => {
    const mode = applyStoredTheme()
    expect(mode).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('toggles between light and dark and persists preference across mounts', () => {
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
})
