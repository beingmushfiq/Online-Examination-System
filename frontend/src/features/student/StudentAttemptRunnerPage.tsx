import { useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eraser,
  Flag,
  RefreshCw,
  Send,
  ShieldAlert,
  WifiOff,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  Badge,
  Button,
  Card,
  CardBody,
  Dialog,
  DialogContent,
  ErrorState,
  Progress,
  RadioOptionGroup,
  Skeleton,
  useToast,
} from '@/components/ui'
import { ApiError } from '@/lib/api/error'
import { ThemeToggle } from '@/lib/theme/theme'
import { formatCountdown } from '@/lib/time/format'
import { studentApi } from './api'
import type { StudentAttempt, StudentAttemptQuestion } from './api'
import {
  clearPendingQueue,
  createTabId,
  openAttemptChannel,
  readPendingQueue,
  removePendingAnswer,
  upsertPendingAnswer,
} from './attemptQueue'
import type { AttemptChannelHandle, ChoiceLetter, PendingAnswerMap } from './attemptQueue'

type SaveStatus = 'idle' | 'saving' | 'saved' | 'queued' | 'syncing' | 'error'

function leaseStorageKey(attemptId: string): string {
  return `oes_lease_${attemptId}`
}

function readStoredLease(attemptId: string | undefined): string | null {
  if (!attemptId) return null
  try {
    return window.sessionStorage.getItem(leaseStorageKey(attemptId))
  } catch {
    return null
  }
}

function writeStoredLease(attemptId: string, token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(leaseStorageKey(attemptId), token)
    } else {
      window.sessionStorage.removeItem(leaseStorageKey(attemptId))
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

export function StudentAttemptRunnerPage() {
  const { attemptId } = useParams<{ attemptId: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { notify } = useToast()

  const [attempt, setAttempt] = useState<StudentAttempt | null>(null)
  const [questions, setQuestions] = useState<StudentAttemptQuestion[]>([])
  const [leaseToken, setLeaseToken] = useState<string | null>(() => readStoredLease(attemptId))
  const [leaseConflict, setLeaseConflict] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<unknown>(null)

  const [currentIndex, setCurrentIndex] = useState(0)
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(() => new Set())
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [submitModalOpen, setSubmitModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [serverOffsetMs, setServerOffsetMs] = useState(0)
  const [remainingSeconds, setRemainingSeconds] = useState(0)
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  const [pendingQueue, setPendingQueue] = useState<PendingAnswerMap>(() => readPendingQueue(attemptId))

  const tabIdRef = useRef<string>(createTabId())
  const channelRef = useRef<AttemptChannelHandle | null>(null)
  const autoSubmittedRef = useRef(false)
  const submitInFlightRef = useRef(false)
  const flushInFlightRef = useRef(false)
  const leaseTokenRef = useRef(leaseToken)
  leaseTokenRef.current = leaseToken
  const leaseConflictRef = useRef(leaseConflict)
  leaseConflictRef.current = leaseConflict
  const pendingQueueRef = useRef(pendingQueue)
  pendingQueueRef.current = pendingQueue
  const questionsRef = useRef(questions)
  questionsRef.current = questions

  const hydrateAttempt = useCallback(async (ensureLease: boolean) => {
    if (!attemptId) return
    try {
      setLoading(true)
      setLoadError(null)
      const { attempt: loaded, serverTime } = await studentApi.getAttempt(attemptId)

      if (loaded.status !== 'in_progress' && loaded.result_id) {
        clearPendingQueue(attemptId)
        navigate(`/student/results/${loaded.result_id}`, { replace: true })
        return
      }

      const offset = new Date(serverTime).getTime() - Date.now()
      const queued = readPendingQueue(attemptId)
      setServerOffsetMs(offset)
      setAttempt(loaded)
      setQuestions(
        loaded.questions.map((q) =>
          queued[q.id] ? { ...q, selected_option: queued[q.id]!.selectedOption } : q,
        ),
      )
      setPendingQueue(queued)
      setRemainingSeconds(
        Math.max(0, Math.floor((new Date(loaded.expires_at).getTime() - (Date.now() + offset)) / 1000)),
      )

      if (ensureLease) {
        try {
          const lease = await studentApi.acquireLease(attemptId, false)
          writeStoredLease(attemptId, lease.lease_token)
          setLeaseToken(lease.lease_token)
          setLeaseConflict(false)
          channelRef.current?.announceActive()
        } catch (err: unknown) {
          if (err instanceof ApiError && (err.code === 'LEASE_HELD' || err.code === 'LEASE_LOST')) {
            setLeaseConflict(true)
          }
        }
      } else {
        const stored = readStoredLease(attemptId)
        if (stored) {
          try {
            await studentApi.heartbeatLease(attemptId, stored)
          } catch (err: unknown) {
            if (err instanceof ApiError && (err.code === 'LEASE_HELD' || err.code === 'LEASE_LOST')) {
              try {
                const fresh = await studentApi.acquireLease(attemptId, false)
                writeStoredLease(attemptId, fresh.lease_token)
                setLeaseToken(fresh.lease_token)
                setLeaseConflict(false)
                channelRef.current?.announceActive()
              } catch {
                writeStoredLease(attemptId, null)
                setLeaseToken(null)
                setLeaseConflict(true)
              }
            }
          }
        }
      }
    } catch (err: unknown) {
      setLoadError(err)
    } finally {
      setLoading(false)
    }
  }, [attemptId, navigate])

  const flushPendingQueue = useCallback(async (): Promise<boolean> => {
    if (!attemptId || flushInFlightRef.current || leaseConflictRef.current) return false
    const entries = Object.values(pendingQueueRef.current)
    if (entries.length === 0) return true

    flushInFlightRef.current = true
    setSaveStatus('syncing')
    let allSynced = true

    try {
      for (const entry of entries) {
        try {
          const saved = await studentApi.saveAnswer(
            attemptId,
            entry.questionId,
            { selected_option: entry.selectedOption, base_revision: entry.baseRevision },
            leaseTokenRef.current,
          )
          const remaining = removePendingAnswer(attemptId, entry.questionId)
          setPendingQueue(remaining)
          pendingQueueRef.current = remaining
          setQuestions((prev) =>
            prev.map((q) =>
              q.id === entry.questionId
                ? {
                    ...q,
                    selected_option: saved.selected_option,
                    revision: saved.revision,
                    answered_at: saved.answered_at,
                  }
                : q,
            ),
          )
        } catch (err: unknown) {
          allSynced = false
          if (err instanceof ApiError && (err.code === 'LEASE_HELD' || err.code === 'LEASE_LOST')) {
            setLeaseConflict(true)
            break
          }
          if (err instanceof ApiError && err.code === 'ANSWER_CONFLICT') {
            const remaining = removePendingAnswer(attemptId, entry.questionId)
            setPendingQueue(remaining)
            pendingQueueRef.current = remaining
            await hydrateAttempt(false)
          } else {
            setSaveStatus('queued')
            break
          }
        }
      }

      if (allSynced && Object.keys(pendingQueueRef.current).length === 0) {
        setSaveStatus('saved')
      }
      return allSynced
    } finally {
      flushInFlightRef.current = false
    }
  }, [attemptId, hydrateAttempt])

  useEffect(() => {
    if (!attemptId) return
    const handle = openAttemptChannel(attemptId, tabIdRef.current, () => {
      writeStoredLease(attemptId, null)
      setLeaseToken(null)
      setLeaseConflict(true)
    })
    channelRef.current = handle
    return () => {
      handle.close()
      channelRef.current = null
    }
  }, [attemptId])

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true)
      void flushPendingQueue()
    }
    const onOffline = () => {
      setIsOnline(false)
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [flushPendingQueue])

  useEffect(() => {
    if (!attemptId) return
    const stored = readStoredLease(attemptId)
    void hydrateAttempt(!stored)
  }, [attemptId, hydrateAttempt])

  const finalizeAndRedirect = useCallback(
    async (trigger: 'manual' | 'client_timer') => {
      if (!attemptId || submitInFlightRef.current) return
      submitInFlightRef.current = true
      setSubmitting(true)
      try {
        if (Object.keys(pendingQueueRef.current).length > 0 && navigator.onLine) {
          await flushPendingQueue()
        }
        const res = await studentApi.submitAttempt(attemptId, trigger, leaseTokenRef.current)
        writeStoredLease(attemptId, null)
        clearPendingQueue(attemptId)
        await queryClient.invalidateQueries({ queryKey: ['student'] })
        notify({
          title: trigger === 'client_timer' ? 'Time expired — examination submitted' : 'Examination submitted',
          tone: 'success',
        })
        navigate(`/student/results/${res.result.id}`, { replace: true })
      } catch (err: unknown) {
        const apiErr = err instanceof ApiError ? err : null
        notify({
          title: 'Submission error',
          description: apiErr?.message ?? 'Unable to submit attempt. Please retry.',
          tone: 'danger',
        })
        if (trigger === 'client_timer') {
          autoSubmittedRef.current = false
        }
      } finally {
        submitInFlightRef.current = false
        setSubmitting(false)
        setSubmitModalOpen(false)
      }
    },
    [attemptId, flushPendingQueue, queryClient, notify, navigate],
  )

  useEffect(() => {
    if (!attempt) return
    const expiresMs = new Date(attempt.expires_at).getTime()

    const tick = () => {
      const serverNow = Date.now() + serverOffsetMs
      const secs = Math.max(0, Math.floor((expiresMs - serverNow) / 1000))
      setRemainingSeconds(secs)
      if (secs === 0 && !autoSubmittedRef.current && attempt.status === 'in_progress') {
        autoSubmittedRef.current = true
        void finalizeAndRedirect('client_timer')
      }
    }

    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [attempt, serverOffsetMs, finalizeAndRedirect])

  useEffect(() => {
    if (!attemptId || !leaseToken || leaseConflict) return
    const heartbeat = window.setInterval(() => {
      void studentApi.heartbeatLease(attemptId, leaseToken).catch((err: unknown) => {
        if (err instanceof ApiError && (err.code === 'LEASE_HELD' || err.code === 'LEASE_LOST')) {
          setLeaseConflict(true)
        }
      })
    }, 25_000)
    return () => window.clearInterval(heartbeat)
  }, [attemptId, leaseToken, leaseConflict])

  const handleSelectOption = async (questionId: string, option: ChoiceLetter | null) => {
    if (!attemptId || leaseConflict) return
    const target = questionsRef.current.find((q) => q.id === questionId)
    if (!target) return

    const previousOption = target.selected_option
    const baseRevision = target.revision

    setQuestions((prev) =>
      prev.map((q) => (q.id === questionId ? { ...q, selected_option: option } : q)),
    )

    if (!navigator.onLine) {
      const nextQueue = upsertPendingAnswer(attemptId, {
        questionId,
        selectedOption: option,
        baseRevision,
        queuedAt: new Date().toISOString(),
      })
      setPendingQueue(nextQueue)
      setSaveStatus('queued')
      return
    }

    setSaveStatus('saving')

    try {
      const saved = await studentApi.saveAnswer(
        attemptId,
        questionId,
        { selected_option: option, base_revision: baseRevision },
        leaseToken,
      )
      const remaining = removePendingAnswer(attemptId, questionId)
      setPendingQueue(remaining)
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === questionId
            ? {
                ...q,
                selected_option: saved.selected_option,
                revision: saved.revision,
                answered_at: saved.answered_at,
              }
            : q,
        ),
      )
      setSaveStatus(Object.keys(remaining).length > 0 ? 'queued' : 'saved')
    } catch (err: unknown) {
      if (err instanceof ApiError && err.kind === 'network') {
        const nextQueue = upsertPendingAnswer(attemptId, {
          questionId,
          selectedOption: option,
          baseRevision,
          queuedAt: new Date().toISOString(),
        })
        setPendingQueue(nextQueue)
        setSaveStatus('queued')
        return
      }

      setSaveStatus('error')
      setQuestions((prev) =>
        prev.map((q) => (q.id === questionId ? { ...q, selected_option: previousOption } : q)),
      )
      if (err instanceof ApiError && (err.code === 'LEASE_HELD' || err.code === 'LEASE_LOST')) {
        setLeaseConflict(true)
      } else if (err instanceof ApiError && err.code === 'ANSWER_CONFLICT') {
        void hydrateAttempt(false)
      } else {
        const apiErr = err instanceof ApiError ? err : null
        notify({
          title: 'Answer could not be saved',
          description: apiErr?.message ?? 'Check connection and retry.',
          tone: 'danger',
        })
      }
    }
  }

  const handleTakeOver = async () => {
    if (!attemptId) return
    try {
      const lease = await studentApi.acquireLease(attemptId, true)
      writeStoredLease(attemptId, lease.lease_token)
      setLeaseToken(lease.lease_token)
      setLeaseConflict(false)
      channelRef.current?.announceTakeover()
      await hydrateAttempt(false)
      notify({ title: 'Session control acquired', tone: 'success' })
    } catch (err: unknown) {
      const apiErr = err instanceof ApiError ? err : null
      notify({ title: 'Takeover failed', description: apiErr?.message ?? 'Unable to acquire lease.', tone: 'danger' })
    }
  }

  const toggleFlag = (questionId: string) => {
    setFlaggedIds((prev) => {
      const next = new Set(prev)
      if (next.has(questionId)) {
        next.delete(questionId)
      } else {
        next.add(questionId)
      }
      return next
    })
  }

  const answeredCount = useMemo(
    () => questions.filter((q) => q.selected_option !== null).length,
    [questions],
  )

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-6 space-y-6">
        <Skeleton className="h-16" />
        <Skeleton className="h-96" />
      </div>
    )
  }

  if (loadError || !attempt || questions.length === 0) {
    return (
      <div className="max-w-3xl mx-auto p-6 space-y-4">
        <ErrorState error={loadError} onRetry={() => void hydrateAttempt(true)} />
        <Link to="/student/exams">
          <Button variant="secondary" size="sm">
            Return to Examinations
          </Button>
        </Link>
      </div>
    )
  }

  const currentQuestion = questions[currentIndex] ?? questions[0]!
  const timerTone =
    remainingSeconds <= 60
      ? 'text-danger'
      : remainingSeconds <= 300
        ? 'text-warning-text'
        : 'text-ink'

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-serif text-lg sm:text-xl font-medium text-ink truncate">
              {attempt.exam_title ?? 'Examination'}
            </h1>
            <p className="text-xs text-ink-muted font-mono">
              Attempt #{attempt.attempt_number} · {answeredCount}/{questions.length} answered
              {saveStatus === 'saving' && ' · Saving…'}
              {saveStatus === 'syncing' && ' · Syncing queued edits…'}
              {saveStatus === 'queued' && ` · ${Object.keys(pendingQueue).length} queued offline`}
              {saveStatus === 'saved' && ' · Saved'}
              {saveStatus === 'error' && ' · Save error'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle />
            <div
              className={`flex items-center gap-1.5 rounded-md border border-border bg-surface-subtle px-3 py-1.5 font-mono text-sm font-semibold tabular-nums ${timerTone}`}
              aria-live="off"
              aria-label="Remaining time"
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>{formatCountdown(remainingSeconds)}</span>
            </div>

            <Button size="sm" onClick={() => setSubmitModalOpen(true)} disabled={leaseConflict || submitting}>
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Submit
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {(!isOnline || Object.keys(pendingQueue).length > 0) && (
          <Card className="border-warning bg-warning-soft">
            <CardBody className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <WifiOff className="h-5 w-5 text-warning-text shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {!isOnline ? 'Connection interrupted — working offline' : 'Pending answers ready to sync'}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {Object.keys(pendingQueue).length > 0
                      ? `${Object.keys(pendingQueue).length} answer change(s) queued locally and will sync automatically when online.`
                      : 'Keep working normally; any responses you select will queue locally until your network returns.'}
                  </p>
                </div>
              </div>
              {isOnline && Object.keys(pendingQueue).length > 0 && (
                <Button size="sm" variant="secondary" onClick={() => void flushPendingQueue()}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Sync now
                </Button>
              )}
            </CardBody>
          </Card>
        )}

        {leaseConflict && (
          <Card className="border-danger bg-danger-soft">
            <CardBody className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="h-5 w-5 text-danger shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-ink">Active session open in another window</p>
                  <p className="text-xs text-ink-muted">
                    Only one active window may submit or edit responses at a time to prevent lost answers.
                  </p>
                </div>
              </div>
              <Button size="sm" variant="danger" onClick={() => void handleTakeOver()}>
                Take Over Session
              </Button>
            </CardBody>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section aria-label="Question viewport" className="lg:col-span-8 space-y-4">
            <Card>
              <CardBody className="space-y-6">
                <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      Question {currentIndex + 1} of {questions.length}
                    </span>
                    <Badge tone="neutral">{currentQuestion.marks} marks</Badge>
                  </div>

                  <Button
                    type="button"
                    variant={flaggedIds.has(currentQuestion.id) ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => toggleFlag(currentQuestion.id)}
                  >
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    {flaggedIds.has(currentQuestion.id) ? 'Flagged' : 'Flag for review'}
                  </Button>
                </div>

                <p className="text-base sm:text-lg font-medium text-ink leading-relaxed">
                  {currentQuestion.question_text}
                </p>

                <RadioOptionGroup
                  ariaLabel={`Answer options for question ${currentIndex + 1}`}
                  value={currentQuestion.selected_option}
                  disabled={leaseConflict || submitting}
                  onValueChange={(val) =>
                    void handleSelectOption(currentQuestion.id, val as 'A' | 'B' | 'C' | 'D')
                  }
                  options={currentQuestion.options.map((opt) => ({
                    value: opt.key,
                    badge: opt.key,
                    label: opt.text,
                  }))}
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={currentQuestion.selected_option === null || leaseConflict}
                    onClick={() => void handleSelectOption(currentQuestion.id, null)}
                  >
                    <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear Choice
                  </Button>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={currentIndex === 0}
                      onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      Previous
                    </Button>
                    {currentIndex < questions.length - 1 ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                      >
                        Next
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    ) : (
                      <Button type="button" size="sm" onClick={() => setSubmitModalOpen(true)} disabled={leaseConflict}>
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Review &amp; Submit
                      </Button>
                    )}
                  </div>
                </div>
              </CardBody>
            </Card>
          </section>

          <aside aria-label="Question navigator" className="lg:col-span-4 space-y-4">
            <Card>
              <CardBody className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>Completion Progress</span>
                    <span className="font-mono">
                      {answeredCount}/{questions.length}
                    </span>
                  </div>
                  <Progress value={answeredCount} max={questions.length} />
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {questions.map((q, idx) => {
                    const isCurrent = idx === currentIndex
                    const isAnswered = q.selected_option !== null
                    const isFlagged = flaggedIds.has(q.id)

                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setCurrentIndex(idx)}
                        aria-label={`Jump to question ${idx + 1}${isAnswered ? ', answered' : ', unanswered'}${isFlagged ? ', flagged' : ''}`}
                        aria-current={isCurrent ? 'true' : undefined}
                        className={`relative h-10 rounded-md border font-mono text-xs font-semibold transition-colors cursor-pointer ${
                          isCurrent
                            ? 'border-accent bg-accent text-accent-fg'
                            : isAnswered
                              ? 'border-success/40 bg-success-soft text-success'
                              : 'border-border bg-surface text-ink hover:border-border-strong'
                        }`}
                      >
                        {idx + 1}
                        {isFlagged && (
                          <span
                            className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-warning border border-surface"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    )
                  })}
                </div>

                <div className="flex flex-wrap gap-3 text-xs text-ink-muted pt-2 border-t border-border">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-accent inline-block" aria-hidden="true" />
                    Current
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-success-soft border border-success/40 inline-block" aria-hidden="true" />
                    Answered
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-warning inline-block" aria-hidden="true" />
                    Flagged
                  </span>
                </div>
              </CardBody>
            </Card>
          </aside>
        </div>
      </main>

      <Dialog open={submitModalOpen} onOpenChange={setSubmitModalOpen}>
        <DialogContent
          title="Submit Examination"
          description="Once submitted, your responses are locked and evaluated immediately."
        >
          <div className="space-y-4">
            <dl className="grid grid-cols-3 gap-3 rounded-md bg-surface-subtle p-3 border border-border text-center">
              <div>
                <dt className="text-xs text-ink-muted">Answered</dt>
                <dd className="font-mono text-base font-semibold text-success mt-0.5">{answeredCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Unanswered</dt>
                <dd className="font-mono text-base font-semibold text-ink mt-0.5">
                  {questions.length - answeredCount}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Flagged</dt>
                <dd className="font-mono text-base font-semibold text-warning-text mt-0.5">{flaggedIds.size}</dd>
              </div>
            </dl>

            {questions.length - answeredCount > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-soft p-3 text-xs text-warning-text">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>You have {questions.length - answeredCount} unanswered question(s). Unanswered items score 0 marks.</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setSubmitModalOpen(false)}>
                Return to Exam
              </Button>
              <Button loading={submitting} onClick={() => void finalizeAndRedirect('manual')}>
                Confirm Final Submit
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
