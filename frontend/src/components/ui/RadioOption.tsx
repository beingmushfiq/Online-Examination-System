import * as RadioGroupPrimitive from '@radix-ui/react-radio-group'
import { cn } from '@/lib/cn'

export interface RadioChoice {
  value: string
  label: string
  badge?: string
  description?: string
}

export interface RadioOptionGroupProps {
  value: string | null
  onValueChange: (value: string) => void
  options: RadioChoice[]
  ariaLabel: string
  disabled?: boolean
  className?: string
}

export function RadioOptionGroup({
  value,
  onValueChange,
  options,
  ariaLabel,
  disabled,
  className,
}: RadioOptionGroupProps) {
  return (
    <RadioGroupPrimitive.Root
      value={value ?? ''}
      onValueChange={onValueChange}
      disabled={disabled}
      aria-label={ariaLabel}
      className={cn('space-y-2.5', className)}
    >
      {options.map((opt) => {
        const isSelected = value === opt.value
        return (
          <RadioGroupPrimitive.Item
            key={opt.value}
            value={opt.value}
            className={cn(
              'w-full flex items-start gap-3 rounded-md border px-4 py-3 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60',
              isSelected
                ? 'border-accent bg-accent-soft/60 text-ink'
                : 'border-border bg-surface hover:border-border-strong hover:bg-surface-subtle/50 text-ink',
            )}
          >
            <span
              className={cn(
                'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                isSelected ? 'border-accent' : 'border-border-strong',
              )}
              aria-hidden="true"
            >
              <RadioGroupPrimitive.Indicator className="h-2 w-2 rounded-full bg-accent" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="flex items-center gap-2">
                {opt.badge && (
                  <span className="font-mono text-xs font-medium text-ink-muted">{opt.badge}</span>
                )}
                <span className="text-sm font-medium text-ink">{opt.label}</span>
              </span>
              {opt.description && (
                <span className="mt-0.5 block text-xs text-ink-muted">{opt.description}</span>
              )}
            </span>
          </RadioGroupPrimitive.Item>
        )
      })}
    </RadioGroupPrimitive.Root>
  )
}
