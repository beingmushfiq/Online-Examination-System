import { cn } from '@/lib/cn'

export interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg'
  className?: string
  showWordmark?: boolean
  wordmarkClassName?: string
}

const sizeClasses: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-7 w-7',
  md: 'h-8 w-8',
  lg: 'h-9 w-9',
}

/**
 * Architectural monogram emblem for Online Examination System:
 * combines an editorial 'O' assessment seal with a precision verification tick.
 */
export function BrandLogo({
  size = 'md',
  className,
  showWordmark = false,
  wordmarkClassName,
}: BrandLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={cn(sizeClasses[size], 'shrink-0')}
      >
        <rect width="36" height="36" rx="8" className="fill-ink" />
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="7"
          className="stroke-surface/15"
          strokeWidth="1"
        />
        <circle
          cx="17.5"
          cy="18"
          r="7.75"
          className="stroke-surface"
          strokeWidth="2.4"
        />
        <path
          d="M14.75 18.2L16.75 20.2L21.5 15.1"
          className="stroke-accent"
          strokeWidth="2.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span className={cn('font-semibold text-sm tracking-tight text-ink', wordmarkClassName)}>
          Online Examination System
        </span>
      )}
    </span>
  )
}
