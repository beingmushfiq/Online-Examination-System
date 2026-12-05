import { Monitor, Moon, Sun } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type ThemeMode = 'light' | 'dark'
export type ThemePreference = 'light' | 'dark' | 'system'

export const THEME_STORAGE_KEY = 'oes-theme'

const THEME_COLOR_BY_MODE: Record<ThemeMode, string> = {
  light: '#F7F8F6',
  dark: '#11151C',
}

export function getStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') {
    return 'light'
  }
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (raw === 'dark' || raw === 'light' || raw === 'system') {
      return raw
    }
    return 'light'
  } catch {
    return 'light'
  }
}

export function getStoredTheme(): ThemeMode {
  return resolveThemePreference(getStoredThemePreference())
}

export function resolveThemePreference(pref: ThemePreference): ThemeMode {
  if (pref === 'dark' || pref === 'light') {
    return pref
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return 'light'
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document === 'undefined') {
    return
  }
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) {
    meta.content = THEME_COLOR_BY_MODE[theme]
  }
}

export function applyStoredTheme(): ThemeMode {
  const pref = getStoredThemePreference()
  const resolved = resolveThemePreference(pref)
  applyTheme(resolved)
  return resolved
}

interface ThemeContextValue {
  theme: ThemeMode
  resolvedTheme: ThemeMode
  preference: ThemePreference
  setTheme: (theme: ThemeMode) => void
  setPreference: (pref: ThemePreference) => void
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  resolvedTheme: 'light',
  preference: 'light',
  setTheme: () => undefined,
  setPreference: () => undefined,
  toggleTheme: () => undefined,
})

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => getStoredThemePreference())
  const [systemTheme, setSystemTheme] = useState<ThemeMode>(() =>
    resolveThemePreference('system'),
  )

  const resolvedTheme: ThemeMode = preference === 'system' ? systemTheme : preference

  useEffect(() => {
    applyTheme(resolvedTheme)
  }, [resolvedTheme])

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference)
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }, [preference])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const sync = () => setSystemTheme(mq.matches ? 'dark' : 'light')
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next)
  }, [])

  const setTheme = useCallback((next: ThemeMode) => {
    setPreferenceState(next)
  }, [])

  const toggleTheme = useCallback(() => {
    setPreferenceState((prev) => {
      const current = prev === 'system' ? systemTheme : prev
      return current === 'dark' ? 'light' : 'dark'
    })
  }, [systemTheme])

  const value = useMemo(
    () => ({
      theme: resolvedTheme,
      resolvedTheme,
      preference,
      setTheme,
      setPreference,
      toggleTheme,
    }),
    [resolvedTheme, preference, setTheme, setPreference, toggleTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext)
}

export function ThemeToggle({
  showLabel = false,
  className = '',
}: {
  showLabel?: boolean
  className?: string
}) {
  const { resolvedTheme, toggleTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle active:scale-[0.98] cursor-pointer',
        className,
      )}
    >
      {isDark ? (
        <Sun className="h-3.5 w-3.5 text-warning-text" aria-hidden="true" />
      ) : (
        <Moon className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
      )}
      {showLabel ? <span>{isDark ? 'Light' : 'Dark'}</span> : null}
    </button>
  )
}

const themeOptions: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

export function ThemePreferenceSelector({
  compact = false,
  className,
}: {
  compact?: boolean
  className?: string
}) {
  const { preference, setPreference } = useTheme()

  return (
    <div
      role="radiogroup"
      aria-label="Theme appearance"
      className={cn(
        'inline-grid grid-cols-3 rounded-md border border-border bg-surface-subtle p-0.5 gap-0.5',
        compact ? 'w-full' : '',
        className,
      )}
    >
      {themeOptions.map((opt) => {
        const Icon = opt.icon
        const selected = preference === opt.value
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => setPreference(opt.value)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-[5px] px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
              selected
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-muted hover:text-ink',
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{opt.label}</span>
          </button>
        )
      })}
    </div>
  )
}
