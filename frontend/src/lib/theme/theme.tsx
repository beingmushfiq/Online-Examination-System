import { Monitor, Moon, Sun } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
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

interface ViewTransitionDocument {
  startViewTransition?: (callback: () => void) => {
    ready: Promise<void>
    finished: Promise<void>
  }
}

function getTransitionOrigin(originEl?: HTMLElement | null): { x: number; y: number } {
  if (typeof window === 'undefined') {
    return { x: 0, y: 0 }
  }
  if (originEl) {
    const rect = originEl.getBoundingClientRect()
    if (rect.width > 0 || rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      }
    }
  }
  return {
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
  }
}

interface ThemeContextValue {
  theme: ThemeMode
  resolvedTheme: ThemeMode
  preference: ThemePreference
  setTheme: (theme: ThemeMode, originEl?: HTMLElement | null) => void
  setPreference: (pref: ThemePreference, originEl?: HTMLElement | null) => void
  toggleTheme: (originEl?: HTMLElement | null) => void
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
  const [systemTheme, setSystemTheme] = useState<ThemeMode>(() => resolveThemePreference('system'))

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

  const applyWithRadialTransition = useCallback(
    (nextPref: ThemePreference, originEl?: HTMLElement | null) => {
      const nextResolved = nextPref === 'system' ? systemTheme : nextPref
      const reducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches

      const docWithVt =
        typeof document !== 'undefined' ? (document as unknown as ViewTransitionDocument) : null

      if (
        !docWithVt ||
        typeof docWithVt.startViewTransition !== 'function' ||
        reducedMotion ||
        nextResolved === resolvedTheme
      ) {
        setPreferenceState(nextPref)
        return
      }

      const { x, y } = getTransitionOrigin(originEl)
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      )

      const transition = docWithVt.startViewTransition(() => {
        applyTheme(nextResolved)
        flushSync(() => {
          setPreferenceState(nextPref)
        })
      })

      void transition.ready
        .then(() => {
          if (typeof document.documentElement.animate === 'function') {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${endRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 420,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              },
            )
          }
        })
        .catch(() => undefined)
    },
    [resolvedTheme, systemTheme],
  )

  const setPreference = useCallback(
    (next: ThemePreference, originEl?: HTMLElement | null) => {
      applyWithRadialTransition(next, originEl)
    },
    [applyWithRadialTransition],
  )

  const setTheme = useCallback(
    (next: ThemeMode, originEl?: HTMLElement | null) => {
      applyWithRadialTransition(next, originEl)
    },
    [applyWithRadialTransition],
  )

  const toggleTheme = useCallback(
    (originEl?: HTMLElement | null) => {
      const next: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark'
      applyWithRadialTransition(next, originEl)
    },
    [applyWithRadialTransition, resolvedTheme],
  )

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

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    toggleTheme(e.currentTarget)
  }

  return (
    <button
      type="button"
      onClick={handleClick}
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
            onClick={(e) => setPreference(opt.value, e.currentTarget)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-[5px] px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
              selected ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink',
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
