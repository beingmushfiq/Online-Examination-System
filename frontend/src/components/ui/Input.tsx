import { forwardRef } from 'react'
import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, hasError, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        'w-full h-10 px-3.5 rounded-md bg-surface text-sm text-ink placeholder:text-ink-subtle border transition-colors',
        hasError
          ? 'border-danger focus:border-danger'
          : 'border-border-strong hover:border-ink-subtle focus:border-accent',
        'disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed',
        className,
      )}
      {...props}
    />
  )
})

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, hasError, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        'w-full min-h-24 px-3.5 py-2.5 rounded-md bg-surface text-sm text-ink placeholder:text-ink-subtle border transition-colors',
        hasError
          ? 'border-danger focus:border-danger'
          : 'border-border-strong hover:border-ink-subtle focus:border-accent',
        'disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed',
        className,
      )}
      {...props}
    />
  )
})
