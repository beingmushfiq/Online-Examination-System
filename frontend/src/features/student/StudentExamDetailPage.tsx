import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, FileCheck, Play } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  ErrorState,
  PageHeader,
  Skeleton,
  useToast,
} from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { ApiError } from '@/lib/api/error'
import { queryKeys } from '@/lib/query/keys'
import { formatDateTime } from '@/lib/time/format'
import { studentApi } from './api'

export function StudentExamDetailPage() {
  const { examId } = useParams<{ examId: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { notify } = useToast()
  const { data: user } = useCurrentUser()
  const timezone = user?.display_timezone ?? 'Asia/Dhaka'

  const [acknowledged, setAcknowledged] = useState(false)

  const examQuery = useQuery({
    queryKey: queryKeys.student.exam(examId ?? ''),
    queryFn: ({ signal }) => studentApi.getExam(examId!, signal),
    enabled: Boolean(examId),
  })

  const startMutation = useMutation({
    mutationFn: () => studentApi.startAttempt(examId!),
    onSuccess: async ({ attempt }) => {
      if (attempt.lease_token) {
        try {
          window.sessionStorage.setItem(`oes_lease_${attempt.id}`, attempt.lease_token)
        } catch {
          // Ignore storage quota errors in restricted contexts.
        }
      }
      await queryClient.invalidateQueries({ queryKey: ['student'] })
      navigate(`/student/attempts/${attempt.id}`)
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null
      notify({
        title: 'Unable to start examination',
        description: apiErr?.message ?? 'Check availability and remaining attempt quota.',
        tone: 'danger',
      })
    },
  })

  if (examQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Examination Briefing" description="Loading rules and schedule…" />
        <Skeleton className="h-64" />
      </div>
    )
  }

  if (examQuery.error || !examQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Examination Briefing" description="Unable to load examination." />
        <ErrorState error={examQuery.error} onRetry={() => void examQuery.refetch()} />
      </div>
    )
  }

  const exam = examQuery.data

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title={exam.title}
        description={exam.description ?? 'Read the timing, scoring, and academic integrity rules carefully before starting.'}
        actions={
          <Link to="/student/exams">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Catalogue
            </Button>
          </Link>
        }
      />

      <Card>
        <CardHeader className="flex items-center justify-between gap-2">
          <h2 className="text-base font-medium text-ink">Examination Parameters</h2>
          <Badge tone={exam.availability_state === 'available' ? 'success' : 'warning'}>
            {exam.availability_state.replace('_', ' ')}
          </Badge>
        </CardHeader>
        <CardBody className="space-y-5">
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-md bg-surface-subtle p-4 border border-border">
            <div>
              <dt className="text-xs text-ink-muted">Duration</dt>
              <dd className="text-sm font-mono font-semibold text-ink mt-0.5 flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
                {exam.duration_minutes} mins
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Questions</dt>
              <dd className="text-sm font-mono font-semibold text-ink mt-0.5">{exam.question_count}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Total / Pass Marks</dt>
              <dd className="text-sm font-mono font-semibold text-ink mt-0.5">
                {exam.total_marks} / {exam.pass_marks}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Remaining Attempts</dt>
              <dd className="text-sm font-mono font-semibold text-ink mt-0.5">
                {exam.attempts_remaining} of {exam.max_attempts}
              </dd>
            </div>
          </dl>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-ink">Candidate Instructions</h3>
            <p className="text-sm text-ink-muted whitespace-pre-line rounded-md border border-border p-4 bg-surface">
              {exam.instructions ||
                'Answer all multiple-choice questions before the countdown ends. Responses save continuously to the server and are recovered automatically if your connection reloads.'}
            </p>
          </div>

          <ul className="space-y-2 text-sm text-ink">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-accent mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                <strong>Result Release Policy:</strong>{' '}
                {exam.result_release_policy === 'immediate'
                  ? 'Results are released immediately upon submission.'
                  : exam.result_release_policy === 'after_exam_closes'
                    ? 'Results become visible once the examination window closes.'
                    : 'Results are held until manually released by an administrator.'}
              </span>
            </li>
            {exam.negative_marking_enabled && (
              <li className="flex items-start gap-2.5 text-warning-text">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  <strong>Negative Marking Active:</strong> Incorrect choices deduct penalty marks; leaving a question unanswered carries zero penalty.
                </span>
              </li>
            )}
            {exam.available_until && (
              <li className="flex items-start gap-2.5">
                <FileCheck className="h-4 w-4 text-ink-muted mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  Window closes on <span className="font-mono">{formatDateTime(exam.available_until, timezone)}</span>
                  {exam.hard_cutoff ? ' (hard cutoff applies to active timers).' : '.'}
                </span>
              </li>
            )}
          </ul>

          {exam.active_attempt_id ? (
            <div className="flex items-center justify-between gap-4 pt-3 border-t border-border">
              <p className="text-sm text-ink">You currently have an active attempt in progress.</p>
              <Link to={`/student/attempts/${exam.active_attempt_id}`}>
                <Button>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Resume Attempt
                </Button>
              </Link>
            </div>
          ) : exam.can_start ? (
            <div className="space-y-4 pt-3 border-t border-border">
              <Checkbox
                id="acknowledge-rules"
                checked={acknowledged}
                onCheckedChange={setAcknowledged}
                label="I understand the duration, scoring rules, and that the server timer begins immediately once started."
              />

              <div className="flex justify-end">
                <Button
                  disabled={!acknowledged}
                  loading={startMutation.isPending}
                  onClick={() => startMutation.mutate()}
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Begin Examination
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-border bg-surface-subtle p-4 text-sm text-ink-muted">
              {exam.attempts_remaining <= 0
                ? 'You have used all permitted attempts for this examination.'
                : 'This examination is not currently open for starting new attempts.'}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
