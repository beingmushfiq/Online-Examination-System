import { cn } from '@/lib/cn'

export interface ProgressProps {
  value: number
  max?: number
  label?: string
  className?: string
}

export function Progress({ value, max = 100, label, className }: ProgressProps) {
  const pct = max <= 0 ? 0 : Math.min(100, Math.max(0, (value / max) * 100))

  return (
    <div
      role="progressbar"
      aria-label={label ?? 'Progress'}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('w-full h-2 rounded-full bg-surface-subtle overflow-hidden', className)}
    >
      <div
        className="h-full bg-accent transition-[width] duration-300 ease-out rounded-full"
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}
