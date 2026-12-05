import { useState } from 'react'
import { resolveMediaUrl } from '@/lib/api/client'
import { cn } from '@/lib/cn'

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

const sizeClasses: Record<AvatarSize, string> = {
  xs: 'h-6 w-6 text-[11px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-20 w-20 text-2xl',
}

function extractInitials(name?: string | null): string {
  const cleaned = (name ?? '').trim()
  if (!cleaned) return 'U'
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length === 1) {
    return parts[0]!.charAt(0).toUpperCase()
  }
  return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase()
}

export interface AvatarProps {
  name?: string | null
  src?: string | null
  size?: AvatarSize
  decorative?: boolean
  className?: string
}

export function Avatar({ name, src, size = 'sm', decorative = false, className }: AvatarProps) {
  const resolvedSrc = resolveMediaUrl(src)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = Boolean(resolvedSrc) && failedSrc !== resolvedSrc

  return (
    <span
      className={cn(
        'relative inline-flex items-center justify-center rounded-full bg-accent-soft text-accent font-semibold overflow-hidden shrink-0 select-none border border-border/60',
        sizeClasses[size],
        className,
      )}
    >
      {showImage ? (
        <img
          src={resolvedSrc ?? undefined}
          alt={decorative ? '' : name ? `${name} profile photo` : 'Profile photo'}
          className="h-full w-full object-cover"
          onError={() => setFailedSrc(resolvedSrc)}
        />
      ) : (
        <span aria-hidden="true">{extractInitials(name)}</span>
      )}
    </span>
  )
}
