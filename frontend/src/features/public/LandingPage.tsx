import { ArrowRight, CheckCircle2, Clock, Lock, ShieldCheck } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { Link } from 'react-router'
import { Badge, Button, Card, CardBody } from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { ThemeToggle } from '@/lib/theme/theme'

const capabilities = [
  {
    icon: Clock,
    title: 'Server-Authoritative Timing',
    body: 'Deadlines are computed and enforced in UTC on the backend, with automatic submission even if a browser closes.',
  },
  {
    icon: ShieldCheck,
    title: 'Immutable Exam Versions',
    body: 'Published examinations freeze their questions, options, and marking rules so historical attempts stay verifiable.',
  },
  {
    icon: Lock,
    title: 'Strict Role & Data Isolation',
    body: 'Answer keys never enter browser state. Sessions use HttpOnly cookies, CSRF protection, and admin TOTP MFA.',
  },
  {
    icon: CheckCircle2,
    title: 'Resilient Answer Persistence',
    body: 'Selections sync continuously with active-tab lease control and revision checks to protect work across refreshes.',
  },
]

export function LandingPage() {
  const reducedMotion = useReducedMotion()
  const { data: user } = useCurrentUser()

  const workspacePath = user ? (user.role === 'admin' ? '/admin' : '/student') : null

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="border-b border-border bg-surface/90 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-md bg-ink text-surface font-serif text-base flex items-center justify-center">
              O
            </span>
            <span className="font-semibold text-sm tracking-tight text-ink">
              Online Examination System
            </span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-2.5">
            <ThemeToggle />
            {workspacePath ? (
              <Link to={workspacePath}>
                <Button size="sm">
                  Open workspace
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="sm">Student registration</Button>
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-8 pt-16 pb-20 sm:pt-24 sm:pb-24">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className="max-w-3xl"
          >
            <Badge tone="accent" className="mb-5">
              Academic Assessment Platform
            </Badge>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.5rem] leading-[1.1] tracking-tight text-ink font-medium">
              Dependable online examinations, engineered for academic integrity.
            </h1>
            <p className="mt-6 text-base sm:text-lg text-ink-muted leading-relaxed max-w-2xl">
              A focused platform combining a distraction-free Student Portal and a structured Admin
              Studio—backed by server-authoritative timers, immutable question snapshots, and
              automated MCQ evaluation.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {workspacePath ? (
                <Link to={workspacePath}>
                  <Button size="lg">
                    Continue to workspace
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              ) : (
                <>
                  <Link to="/register">
                    <Button size="lg">
                      Register as a student
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button variant="secondary" size="lg">
                      Sign in to your account
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </motion.div>

          <div className="mt-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {capabilities.map((cap, idx) => {
              const Icon = cap.icon
              return (
                <motion.div
                  key={cap.title}
                  initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: reducedMotion ? 0 : 0.06 * idx }}
                >
                  <Card className="h-full">
                    <CardBody className="space-y-3">
                      <div className="h-9 w-9 rounded-md bg-accent-soft text-accent flex items-center justify-center">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <h2 className="text-sm font-semibold text-ink">{cap.title}</h2>
                      <p className="text-sm text-ink-muted leading-relaxed">{cap.body}</p>
                    </CardBody>
                  </Card>
                </motion.div>
              )
            })}
          </div>
        </section>

        <section className="border-t border-border bg-surface">
          <div className="max-w-6xl mx-auto px-4 sm:px-8 py-16 grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-2.5">
              <p className="font-mono text-xs uppercase tracking-wider text-accent">Workspace 01</p>
              <h2 className="font-serif text-2xl font-medium text-ink">Student Portal</h2>
              <p className="text-sm text-ink-muted leading-relaxed">
                Browse scheduled examinations, review instructions before the clock starts, navigate
                questions cleanly with live persistence indicators, and inspect finalized attempt
                history.
              </p>
            </div>
            <div className="space-y-2.5">
              <p className="font-mono text-xs uppercase tracking-wider text-accent">Workspace 02</p>
              <h2 className="font-serif text-2xl font-medium text-ink">Admin Studio</h2>
              <p className="text-sm text-ink-muted leading-relaxed">
                Curate categorized MCQ banks, assemble versioned examinations with custom marking
                rules, monitor participation analytics, manage student accounts, and review audit
                trails.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-canvas">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-muted">
          <p>Online Examination System — Department of Computer Science &amp; Engineering</p>
          <p className="font-mono">UTC Storage · Asia/Dhaka Display</p>
        </div>
      </footer>
    </div>
  )
}
