import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/cn'

export interface CopyButtonProps {
  value: string
  label?: string
  copiedLabel?: string
  className?: string
  size?: 'xs' | 'sm'
}

export function CopyButton({
  value,
  label = 'Copy',
  copiedLabel = 'Copied',
  className,
  size = 'xs',
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
      timerRef.current = window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard failures in restricted headless environments.
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={copied ? `${copiedLabel} to clipboard` : `${label} to clipboard`}
      className={cn(
        'inline-flex items-center gap-1 rounded-sm border border-border bg-surface text-ink-muted hover:text-ink hover:border-border-strong hover:bg-surface-subtle transition-colors cursor-pointer',
        size === 'xs' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs',
        copied ? 'border-success/40 bg-success-soft text-success' : '',
        className,
      )}
    >
      {copied ? (
        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  )
}
