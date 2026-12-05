import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Card, CardBody } from '@/components/ui'
import { ThemeToggle } from '@/lib/theme/theme'

export interface AuthCardLayoutProps {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthCardLayout({ title, subtitle, children, footer }: AuthCardLayoutProps) {
  const reducedMotion = useReducedMotion()

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center px-4 py-12 relative">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
        <ThemeToggle />
      </div>
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: 'easeOut' }}
        className="w-full max-w-md"
      >
        <div className="mb-8 text-center">
          <Link to="/" className="inline-flex items-center gap-2.5 mb-5">
            <span className="h-9 w-9 rounded-md bg-ink text-surface font-serif text-base flex items-center justify-center">
              O
            </span>
            <span className="font-semibold text-sm tracking-tight text-ink">
              Online Examination System
            </span>
          </Link>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-ink">{title}</h1>
          <p className="mt-1.5 text-sm text-ink-muted">{subtitle}</p>
        </div>

        <Card>
          <CardBody className="p-6 sm:p-7">{children}</CardBody>
        </Card>

        {footer && <div className="mt-5 text-center text-sm text-ink-muted">{footer}</div>}
      </motion.div>
    </div>
  )
}
