import { useEffect, useState } from 'react'

/**
 * Returns true when the viewport is narrower than `breakpointPx` (default 1280px / Tailwind `xl`),
 * where a sidebar + multi-column data table would crowd horizontally.
 * Defaults to `false` in SSR and jsdom where matchMedia returns false for max-width queries.
 */
export function useIsCompactViewport(breakpointPx = 1280): boolean {
  const query = `(max-width: ${breakpointPx - 1}px)`

  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false
    }
    return window.matchMedia(query).matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined
    }
    const mql = window.matchMedia(query)
    const onChange = (event: MediaQueryListEvent) => setIsCompact(event.matches)
    setIsCompact(mql.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [query])

  return isCompact
}
