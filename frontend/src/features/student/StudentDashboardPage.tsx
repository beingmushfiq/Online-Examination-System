import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Award, BookOpen, CalendarClock, CheckCircle2, Clock, Play } from 'lucide-react'
import { Link } from 'react-router'
import {
  AnimatedNumber,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { queryKeys } from '@/lib/query/keys'
import { formatDateTime, formatPercentage } from '@/lib/time/format'
import { studentApi } from './api'

export function StudentDashboardPage() {
  const { data: user } = useCurrentUser()
  const timezone = user?.display_timezone ?? 'Asia/Dhaka'

  const dashboardQuery = useQuery({
    queryKey: queryKeys.student.dashboard,
    queryFn: ({ signal }) => studentApi.dashboard(signal),
  })

  if (dashboardQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={`Welcome, ${user?.name ?? 'Student'}`}
          description="View scheduled examinations, resume active sessions, and inspect evaluated transcripts."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-56" />
      </div>
    )
  }

  if (dashboardQuery.error || !dashboardQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader title={`Welcome, ${user?.name ?? 'Student'}`} description="Student Portal overview." />
        <ErrorState error={dashboardQuery.error} onRetry={() => void dashboardQuery.refetch()} />
      </div>
    )
  }

  const { summary, active_attempt, available_exams, upcoming_exams, recent_results } = dashboardQuery.data

  const metricCards = [
    {
      label: 'Available Exams',
      value: summary.available_exams_count,
      isPercent: false,
      icon: BookOpen,
      to: '/student/exams',
    },
    {
      label: 'Completed Attempts',
      value: summary.completed_attempts_count,
      isPercent: false,
      icon: CheckCircle2,
      to: '/student/results',
    },
    {
      label: 'Passed Exams',
      value: summary.passed_count,
      isPercent: false,
      icon: Award,
      to: '/student/results',
    },
    {
      label: 'Average Score',
      value: summary.average_percentage,
      isPercent: true,
      icon: Clock,
      to: '/student/results',
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${user?.name ?? 'Student'}`}
        description="Your academic examination workspace. All metrics and results reflect recorded backend submissions."
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="success">{user?.status ?? 'active'}</Badge>
            <Link to="/student/exams">
              <Button size="sm">
                Browse Examinations
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        }
      />

      {active_attempt && (
        <Card className="border-accent bg-accent-soft">
          <CardBody className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge tone="accent">In Progress</Badge>
                <span className="text-sm font-semibold text-ink">
                  {active_attempt.exam_title ?? 'Active Examination'}
                </span>
              </div>
              <p className="text-xs text-ink-muted">
                Timer expires at <span className="font-mono text-ink">{formatDateTime(active_attempt.expires_at, timezone)}</span>.
              </p>
            </div>
            <Link to={`/student/attempts/${active_attempt.id}`}>
              <Button size="sm">
                <Play className="h-4 w-4" aria-hidden="true" />
                Resume Examination
              </Button>
            </Link>
          </CardBody>
        </Card>
      )}

      <section aria-label="Student summary metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metricCards.map((item) => {
          const Icon = item.icon
          return (
            <Link key={item.label} to={item.to} className="group block">
              <Card interactive>
                <CardBody className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">{item.label}</p>
                    <p className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-ink tabular-nums">
                      {item.value === null ? (
                        '—'
                      ) : item.isPercent ? (
                        <AnimatedNumber value={item.value} decimals={2} suffix="%" />
                      ) : (
                        <AnimatedNumber value={item.value} />
                      )}
                    </p>
                  </div>
                  <div className="rounded-md bg-surface-subtle p-2 text-ink-muted group-hover:text-accent">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                </CardBody>
              </Card>
            </Link>
          )
        })}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-medium text-ink">Open Examinations</h2>
              <p className="text-xs text-ink-muted">Published assessments open for attempts right now.</p>
            </div>
            <Link to="/student/exams" className="text-xs font-medium text-accent hover:underline shrink-0 whitespace-nowrap">
              Full catalogue
            </Link>
          </CardHeader>
          <CardBody>
            {available_exams.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="No examinations currently open"
                description="When an instructor publishes an exam inside your cohort window, it will appear here."
              />
            ) : (
              <ul className="divide-y divide-border">
                {available_exams.map((exam) => (
                  <li key={exam.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-ink truncate">{exam.title}</p>
                      <p className="text-xs text-ink-muted font-mono">
                        {exam.duration_minutes}m · {exam.question_count} questions · {exam.attempts_remaining} left
                      </p>
                    </div>
                    <Link to={`/student/exams/${exam.id}`}>
                      <Button variant={exam.active_attempt_id ? 'primary' : 'secondary'} size="sm">
                        {exam.active_attempt_id ? 'Resume' : 'View'}
                      </Button>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-medium text-ink">Recent Submissions</h2>
              <p className="text-xs text-ink-muted">Historical attempt records and released evaluations.</p>
            </div>
            <Link to="/student/results" className="text-xs font-medium text-accent hover:underline shrink-0 whitespace-nowrap">
              All results
            </Link>
          </CardHeader>
          <CardBody>
            {recent_results.length === 0 ? (
              <EmptyState
                icon={<Award className="h-5 w-5" />}
                title="No examination attempts yet"
                description="Completed attempts and released grades will appear here automatically."
              />
            ) : (
              <ul className="divide-y divide-border">
                {recent_results.map((res) => (
                  <li key={res.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-ink truncate">{res.exam_title}</p>
                      <p className="text-xs text-ink-muted font-mono">
                        Attempt #{res.attempt_number ?? 1} · {formatDateTime(res.submitted_at, timezone)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {res.score_visible && res.percentage !== null ? (
                        <Badge tone={res.passed ? 'success' : 'danger'}>
                          {formatPercentage(Number(res.percentage))}
                        </Badge>
                      ) : (
                        <Badge tone="warning">{res.visibility.replace('_', ' ')}</Badge>
                      )}
                      <Link to={`/student/results/${res.id}`}>
                        <Button variant="ghost" size="sm">
                          Open
                        </Button>
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      {upcoming_exams.length > 0 && (
        <Card>
          <CardHeader className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <h2 className="text-base font-medium text-ink">Upcoming Scheduled Windows</h2>
          </CardHeader>
          <CardBody>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {upcoming_exams.map((exam) => (
                <li key={exam.id} className="rounded-md border border-border p-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-ink">{exam.title}</p>
                    <p className="text-xs text-ink-muted font-mono">
                      Opens {formatDateTime(exam.available_from, timezone)}
                    </p>
                  </div>
                  <Link to={`/student/exams/${exam.id}`}>
                    <Button variant="ghost" size="sm">
                      Details
                    </Button>
                  </Link>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
    </div>
  )
}
