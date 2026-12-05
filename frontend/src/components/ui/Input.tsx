import { Eye, EyeOff } from 'lucide-react'
import { forwardRef, useState } from 'react'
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

export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputProps, 'type'>>(
  function PasswordInput({ className, ...props }, ref) {
    const [visible, setVisible] = useState(false)

    return (
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          className={cn('pr-10', className)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide secret characters' : 'Reveal secret characters'}
          aria-pressed={visible}
          title={visible ? 'Hide' : 'Show'}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-1 text-ink-muted hover:text-ink transition-colors cursor-pointer"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    )
  },
)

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
