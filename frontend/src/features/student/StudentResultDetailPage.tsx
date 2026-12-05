import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Award, CheckCircle2, Lock, XCircle } from 'lucide-react'
import { Link, useParams } from 'react-router'
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorState,
  PageHeader,
  Skeleton,
} from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { queryKeys } from '@/lib/query/keys'
import { formatDateTime, formatPercentage } from '@/lib/time/format'
import { studentApi } from './api'

export function StudentResultDetailPage() {
  const { resultId } = useParams<{ resultId: string }>()
  const { data: user } = useCurrentUser()
  const timezone = user?.display_timezone ?? 'Asia/Dhaka'

  const resultQuery = useQuery({
    queryKey: queryKeys.student.result(resultId ?? ''),
    queryFn: ({ signal }) => studentApi.getResult(resultId!, signal),
    enabled: Boolean(resultId),
  })

  if (resultQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Examination Transcript" description="Loading evaluation details…" />
        <Skeleton className="h-48" />
      </div>
    )
  }

  if (resultQuery.error || !resultQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Examination Transcript" description="Unable to load result." />
        <ErrorState error={resultQuery.error} onRetry={() => void resultQuery.refetch()} />
      </div>
    )
  }

  const result = resultQuery.data

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title={result.exam_title}
        description={`Attempt #${result.attempt_number ?? 1} · Submitted ${formatDateTime(result.submitted_at, timezone)}`}
        actions={
          <Link to="/student/results">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              All Results
            </Button>
          </Link>
        }
      />

      {!result.score_visible ? (
        <Card>
          <CardBody className="py-10 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-warning-soft text-warning-text">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-medium text-ink">
              {result.visibility === 'withheld' ? 'Result Withheld' : 'Results Pending Release'}
            </h2>
            <p className="text-sm text-ink-muted max-w-md mx-auto">
              {result.visibility === 'withheld'
                ? 'This evaluation has been temporarily withheld by your instructor.'
                : 'Your submission is safely recorded. Scores will unlock automatically once released according to the examination schedule.'}
            </p>
          </CardBody>
        </Card>
      ) : (
        <>
          <Card>
            <CardBody className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-ink-muted">Score</p>
                <p className="font-mono text-2xl font-semibold text-ink mt-1 tabular-nums">
                  {result.score} <span className="text-sm font-normal text-ink-muted">/ {result.total_marks}</span>
                </p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-ink-muted">Percentage</p>
                <p className="font-mono text-2xl font-semibold text-ink mt-1 tabular-nums">
                  {formatPercentage(Number(result.percentage ?? 0))}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-ink-muted">Standing</p>
                <div className="mt-2">
                  <Badge tone={result.passed ? 'success' : 'danger'}>{result.passed ? 'Passed' : 'Failed'}</Badge>
                </div>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-ink-muted">Summary</p>
                <p className="font-mono text-xs text-ink mt-2">
                  {result.correct_count ?? 0} right · {result.incorrect_count ?? 0} wrong · {result.unanswered_count ?? 0}{' '}
                  blank
                </p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                <h2 className="text-base font-medium text-ink">Question Breakdown</h2>
              </div>
              {!result.answer_keys_visible && (
                <Badge tone="neutral">Answer keys withheld by exam policy</Badge>
              )}
            </CardHeader>
            <CardBody>
              {!result.questions || result.questions.length === 0 ? (
                <p className="text-sm text-ink-muted">Detailed response breakdown is not available.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {result.questions.map((item) => (
                    <li key={item.position} className="py-4 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-medium text-ink">
                          <span className="font-mono text-xs text-ink-muted mr-2">Q{item.position}.</span>
                          {item.question_text}
                        </p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.is_correct ? (
                            <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                          ) : (
                            <XCircle className="h-4 w-4 text-danger" aria-hidden="true" />
                          )}
                          <span className="font-mono text-xs font-medium text-ink">
                            {item.marks_awarded} / {item.marks}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs font-mono text-ink-muted">
                        Your choice:{' '}
                        <span className="text-ink font-semibold">
                          {item.selected_option ? `${item.selected_option} (${item.options[item.selected_option]})` : 'Unanswered'}
                        </span>
                      </p>

                      {result.answer_keys_visible && item.correct_answer && (
                        <div className="rounded-md bg-surface-subtle p-3 text-xs space-y-1 border border-border">
                          <p className="font-mono text-ink">
                            Correct answer:{' '}
                            <span className="font-semibold text-success">
                              {item.correct_answer} ({item.options[item.correct_answer]})
                            </span>
                          </p>
                          {item.explanation && <p className="text-ink-muted">{item.explanation}</p>}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </>
      )}
    </div>
  )
}
