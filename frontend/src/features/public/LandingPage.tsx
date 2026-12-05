import gsap from 'gsap'
import Lenis from 'lenis'
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { BackToTopButton, Badge, Button, Card, CardBody, ScrollProgressBar } from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { cn } from '@/lib/cn'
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
    body: 'Selections sync continuously with single-tab lease control, revision checks, and automatic reconnect recovery.',
  },
]

const lifecycleSteps = [
  {
    step: '01',
    title: 'Publish & Freeze',
    detail: 'Drafted question sets lock into immutable snapshots (`exam_versions`) prior to student access.',
  },
  {
    step: '02',
    title: 'Acquire Tab Lease',
    detail: 'Candidate confirms briefing rules; server stamps UTC deadline and assigns an active tab lease.',
  },
  {
    step: '03',
    title: 'Sync Optimistically',
    detail: 'Responses persist incrementally with revision guards and queue locally during transient offline drops.',
  },
  {
    step: '04',
    title: 'Row-Locked Evaluation',
    detail: 'Submission acquires an exclusive MySQL row lock so manual or timer expiry creates exactly one result.',
  },
]

type PreviewTab = 'student' | 'admin'

const workspacePreviews: Record<
  PreviewTab,
  {
    eyebrow: string
    title: string
    summary: string
    highlights: Array<{ label: string; detail: string }>
    icon: typeof BookOpen
  }
> = {
  student: {
    eyebrow: 'Workspace 01 · Distraction-Free Delivery',
    title: 'Student Portal & Timed Examination Runner',
    summary:
      'Focused typography, keyboard-accessible question navigation, live backend save verification, and visibility-controlled transcripts.',
    icon: BookOpen,
    highlights: [
      { label: 'Server-Synced Countdown', detail: 'Monospace `tabular-nums` clock calibrated from server UTC time' },
      { label: 'Multi-Tab & Offline Protection', detail: 'BroadcastChannel tab lock + local queue flush on reconnect' },
      { label: 'Withheld Key Safeguard', detail: 'Answer keys remain excluded from payloads until policy permits review' },
    ],
  },
  admin: {
    eyebrow: 'Workspace 02 · Governance & Psychometrics',
    title: 'Admin Studio & Operations Console',
    summary:
      'Categorized MCQ curation with OWASP formula-safe CSV workflows, 5-step versioned exam builder, item analytics, and sudo-gated controls.',
    icon: Award,
    highlights: [
      { label: '5-Step Versioned Builder', detail: 'Live mark aggregation, negative marking options, and clean drafts' },
      { label: 'Item-Level Analytics', detail: 'Facility rates, distractor spread, and upper/lower discrimination index' },
      { label: 'Sudo & MFA Governance', detail: 'Re-authentication with TOTP + audit trails on sensitive sweeps' },
    ],
  },
}

export function LandingPage() {
  const reducedMotion = useReducedMotion()
  const { data: user } = useCurrentUser()
  const [previewTab, setPreviewTab] = useState<PreviewTab>('student')
  const heroScopeRef = useRef<HTMLDivElement | null>(null)
  const lenisRef = useRef<Lenis | null>(null)

  const workspacePath = user ? (user.role === 'admin' ? '/admin' : '/student') : null

  useEffect(() => {
    if (reducedMotion) {
      return undefined
    }

    const lenis = new Lenis({
      duration: 1.0,
      easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)),
      smoothWheel: true,
    })
    lenisRef.current = lenis

    let rafId = 0
    const raf = (time: number) => {
      lenis.raf(time)
      rafId = window.requestAnimationFrame(raf)
    }
    rafId = window.requestAnimationFrame(raf)

    return () => {
      window.cancelAnimationFrame(rafId)
      lenis.destroy()
      lenisRef.current = null
    }
  }, [reducedMotion])

  useEffect(() => {
    if (reducedMotion || !heroScopeRef.current) {
      return undefined
    }
    const ctx = gsap.context(() => {
      gsap.from('.oes-hero-reveal', {
        opacity: 0,
        y: 16,
        duration: 0.55,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      })
    }, heroScopeRef)

    return () => ctx.revert()
  }, [reducedMotion])

  const activePreview = workspacePreviews[previewTab]
  const PreviewIcon = activePreview.icon

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <ScrollProgressBar />

      <header className="border-b border-border bg-surface/90 backdrop-blur-xs sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <span className="h-8 w-8 rounded-md bg-ink text-surface font-serif text-base flex items-center justify-center">
              O
            </span>
            <span className="font-semibold text-sm tracking-tight text-ink sm:hidden">OES</span>
            <span className="font-semibold text-sm tracking-tight text-ink hidden sm:inline">
              Online Examination System
            </span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-2.5 shrink-0">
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
                  <Button size="sm">
                    <span className="sm:hidden">Register</span>
                    <span className="hidden sm:inline">Student registration</span>
                  </Button>
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section ref={heroScopeRef} className="max-w-6xl mx-auto px-4 sm:px-8 pt-14 pb-16 sm:pt-20 sm:pb-20">
          <div className="max-w-3xl">
            <div className="oes-hero-reveal">
              <Badge tone="accent" className="mb-5">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Academic Assessment Platform
              </Badge>
            </div>
            <h1 className="oes-hero-reveal font-serif text-4xl sm:text-5xl lg:text-[3.5rem] leading-[1.08] tracking-tight text-ink font-medium">
              Dependable online examinations, engineered for academic integrity.
            </h1>
            <p className="oes-hero-reveal mt-6 text-base sm:text-lg text-ink-muted leading-relaxed max-w-2xl">
              A focused platform combining a distraction-free Student Portal and a structured Admin
              Studio—backed by server-authoritative timers, immutable question snapshots, and
              automated MCQ evaluation.
            </p>
            <div className="oes-hero-reveal mt-8 flex flex-wrap items-center gap-3">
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

            <div className="oes-hero-reveal mt-10 pt-6 border-t border-border flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono text-ink-muted">
              <span>UTC Server Deadlines</span>
              <span aria-hidden="true">·</span>
              <span>Immutable Exam Snapshots</span>
              <span aria-hidden="true">·</span>
              <span>TOTP MFA &amp; Sudo Governance</span>
              <span aria-hidden="true">·</span>
              <span>WCAG 2.2 AA Contrast</span>
            </div>
          </div>

          <div className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {capabilities.map((cap, idx) => {
              const Icon = cap.icon
              return (
                <motion.div
                  key={cap.title}
                  initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: reducedMotion ? 0 : 0.06 * idx }}
                >
                  <Card interactive className="h-full">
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
          <div className="max-w-6xl mx-auto px-4 sm:px-8 py-16 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-wider text-accent">Architecture Overview</p>
                <h2 className="font-serif text-2xl sm:text-3xl font-medium text-ink mt-1">
                  Two dedicated workspaces built on one verifiable core
                </h2>
              </div>

              <div
                role="tablist"
                aria-label="Workspace preview selector"
                className="inline-flex rounded-md border border-border bg-surface-subtle p-1 gap-1 self-start"
              >
                {(['student', 'admin'] as const).map((tabKey) => {
                  const selected = previewTab === tabKey
                  return (
                    <button
                      key={tabKey}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setPreviewTab(tabKey)}
                      className={cn(
                        'relative rounded-sm px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                        selected ? 'text-ink' : 'text-ink-muted hover:text-ink',
                      )}
                    >
                      {selected && (
                        <motion.span
                          layoutId="landing-workspace-pill"
                          aria-hidden="true"
                          transition={
                            reducedMotion
                              ? { duration: 0.01 }
                              : { type: 'spring', stiffness: 450, damping: 35 }
                          }
                          className="absolute inset-0 rounded-sm bg-surface shadow-xs border border-border"
                        />
                      )}
                      <span className="relative z-10">
                        {tabKey === 'student' ? 'Student Portal' : 'Admin Studio'}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <motion.div
              key={previewTab}
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
            >
              <Card>
                <CardBody className="grid grid-cols-1 lg:grid-cols-12 gap-8 p-6 sm:p-8">
                  <div className="lg:col-span-5 space-y-3">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-accent-soft text-accent">
                      <PreviewIcon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <p className="font-mono text-xs uppercase tracking-wider text-accent">
                      {activePreview.eyebrow}
                    </p>
                    <h3 className="font-serif text-xl sm:text-2xl font-medium text-ink">
                      {activePreview.title}
                    </h3>
                    <p className="text-sm text-ink-muted leading-relaxed">{activePreview.summary}</p>
                  </div>

                  <div className="lg:col-span-7 grid grid-cols-1 gap-3">
                    {activePreview.highlights.map((item) => (
                      <div
                        key={item.label}
                        className="rounded-md border border-border bg-canvas/60 px-4 py-3.5 flex items-start gap-3"
                      >
                        <CheckCircle2 className="h-4 w-4 text-success mt-0.5 shrink-0" aria-hidden="true" />
                        <div>
                          <p className="text-sm font-medium text-ink">{item.label}</p>
                          <p className="text-xs text-ink-muted mt-0.5">{item.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardBody>
              </Card>
            </motion.div>

            <div className="pt-6 border-t border-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {lifecycleSteps.map((item) => (
                <div key={item.step} className="space-y-1.5">
                  <span className="font-mono text-xs font-semibold text-accent">{item.step}</span>
                  <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                  <p className="text-xs text-ink-muted leading-relaxed">{item.detail}</p>
                </div>
              ))}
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

      <BackToTopButton
        onScrollTop={() => {
          if (lenisRef.current) {
            lenisRef.current.scrollTo(0)
            return
          }
          window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
        }}
      />
    </div>
  )
}
