import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileText,
  Plus,
  Users,
} from 'lucide-react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from 'recharts'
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { useChartTheme } from '@/lib/charts/useChartTheme'
import { queryKeys } from '@/lib/query/keys'
import { formatDateTime, formatPercentage } from '@/lib/time/format'
import { adminApi } from './api'

function visibilityTone(visibility: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (visibility === 'released') return 'success'
  if (visibility === 'withheld') return 'danger'
  if (visibility === 'pending_release') return 'warning'
  return 'neutral'
}

export function AdminDashboardPage() {
  const { data: user } = useCurrentUser()
  const timezone = user?.display_timezone ?? 'UTC'
  const chartTheme = useChartTheme()

  const dashboardQuery = useQuery({
    queryKey: queryKeys.admin.dashboard,
    queryFn: ({ signal }) => adminApi.dashboard(signal),
  })

  if (dashboardQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Admin Studio"
          description="Live platform activity, question inventory, examination analytics, and governance telemetry."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    )
  }

  if (dashboardQuery.error || !dashboardQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Admin Studio" description="Live platform overview." />
        <ErrorState error={dashboardQuery.error} onRetry={() => void dashboardQuery.refetch()} />
      </div>
    )
  }

  const { metrics, participation, score_distribution, recent_results, recent_activity } = dashboardQuery.data
  const hasParticipation = participation.some((item) => item.attempts_count > 0)
  const hasScores = score_distribution.some((bucket) => bucket.count > 0)

  const metricCards = [
    {
      label: 'Registered Students',
      value: metrics.total_students,
      icon: Users,
      to: '/admin/users',
    },
    {
      label: 'Published Exams',
      value: metrics.published_exams,
      icon: FileText,
      to: '/admin/exams',
    },
    {
      label: 'Bank Questions',
      value: metrics.total_questions,
      icon: BookOpen,
      to: '/admin/questions',
    },
    {
      label: 'Total Attempts',
      value: metrics.total_attempts,
      icon: ClipboardCheck,
      to: '/admin/results',
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Studio"
        description="Real-time overview derived directly from recorded student registrations, question bank items, attempts, and audit telemetry."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/admin/questions">
              <Button variant="secondary" size="sm">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                Question Bank
              </Button>
            </Link>
            <Link to="/admin/exams/new">
              <Button size="sm">
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Examination
              </Button>
            </Link>
          </div>
        }
      />

      <section aria-label="Key platform metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metricCards.map((item) => {
          const Icon = item.icon
          return (
            <Link key={item.label} to={item.to} className="group block">
              <Card interactive>
                <CardBody className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">{item.label}</p>
                    <p className="font-mono text-3xl font-semibold tracking-tight text-ink tabular-nums">
                      <AnimatedNumber value={item.value} />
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

      <section aria-label="Examination charts" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-medium text-ink">Exam Participation</h2>
              <p className="text-xs text-ink-muted">Attempts recorded across recent examinations.</p>
            </div>
            <BarChart3 className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
          </CardHeader>
          <CardBody>
            {participation.length === 0 || !hasParticipation ? (
              <EmptyState
                icon={<BarChart3 className="h-5 w-5" />}
                title="No examination attempts yet"
                description="Participation bars will populate once students start published examinations."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={participation} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} vertical={false} />
                    <XAxis
                      dataKey="title"
                      tick={{ fontSize: 12, fill: chartTheme.axis }}
                      tickLine={false}
                      axisLine={{ stroke: chartTheme.grid }}
                      interval={0}
                      tickFormatter={(val: string) => (val.length > 14 ? `${val.slice(0, 14)}…` : val)}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: chartTheme.axis }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <RechartsTooltip
                      cursor={{ fill: chartTheme.cursor }}
                      contentStyle={{
                        backgroundColor: chartTheme.tooltipBg,
                        borderColor: chartTheme.tooltipBorder,
                        color: chartTheme.tooltipInk,
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="attempts_count" name="Attempts" fill={chartTheme.primary} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-medium text-ink">Score Distribution</h2>
              <p className="text-xs text-ink-muted">Percentage bands across evaluated submissions.</p>
            </div>
            <Award className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
          </CardHeader>
          <CardBody>
            {!hasScores ? (
              <EmptyState
                icon={<Award className="h-5 w-5" />}
                title="No evaluated results yet"
                description="Score distribution appears automatically after students submit examinations."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={score_distribution} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} vertical={false} />
                    <XAxis
                      dataKey="band"
                      tick={{ fontSize: 12, fill: chartTheme.axis }}
                      tickLine={false}
                      axisLine={{ stroke: chartTheme.grid }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: chartTheme.axis }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <RechartsTooltip
                      cursor={{ fill: chartTheme.cursor }}
                      contentStyle={{
                        backgroundColor: chartTheme.tooltipBg,
                        borderColor: chartTheme.tooltipBorder,
                        color: chartTheme.tooltipInk,
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Results" fill={chartTheme.secondary} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>
      </section>

      <section aria-label="Recent results and activity" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex items-center justify-between gap-2">
            <h2 className="text-base font-medium text-ink">Recent Submissions</h2>
            <Link to="/admin/results" className="text-xs font-medium text-accent hover:underline shrink-0 whitespace-nowrap">
              View all results
            </Link>
          </CardHeader>
          <CardBody className="p-0">
            {recent_results.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<Award className="h-5 w-5" />}
                  title="No submissions recorded"
                  description="Student submission results will appear here once exams are completed."
                />
              </div>
            ) : (
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Student</TableHeaderCell>
                    <TableHeaderCell>Exam</TableHeaderCell>
                    <TableHeaderCell>Score</TableHeaderCell>
                    <TableHeaderCell>Visibility</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {recent_results.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="font-medium text-ink">{row.student?.name ?? 'Unknown'}</div>
                        <div className="text-xs text-ink-muted">{row.student?.email}</div>
                      </TableCell>
                      <TableCell>
                        <span className="text-ink">{row.exam?.title ?? 'Examination'}</span>
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {row.score}/{row.total_marks} ({formatPercentage(Number(row.percentage))})
                      </TableCell>
                      <TableCell>
                        <Badge tone={visibilityTone(row.visibility)}>{row.visibility.replace('_', ' ')}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between gap-2">
            <h2 className="text-base font-medium text-ink">Recent Audit Activity</h2>
            <Link to="/admin/audit-logs" className="text-xs font-medium text-accent hover:underline shrink-0 whitespace-nowrap">
              Full audit log
            </Link>
          </CardHeader>
          <CardBody>
            {recent_activity.length === 0 ? (
              <EmptyState
                icon={<Activity className="h-5 w-5" />}
                title="No audit events yet"
                description="Administrative and security events are logged automatically."
              />
            ) : (
              <ul className="divide-y divide-border">
                {recent_activity.map((entry) => (
                  <li key={entry.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-medium text-ink truncate font-mono">{entry.action}</p>
                      <p className="text-xs text-ink-muted truncate">
                        {entry.actor_name} {entry.target_type ? `· ${entry.target_type}` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 text-right space-y-1">
                      <Badge
                        tone={
                          entry.outcome === 'success'
                            ? 'success'
                            : entry.outcome === 'denied'
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        {entry.outcome}
                      </Badge>
                      <p className="text-xs text-ink-subtle font-mono">
                        {formatDateTime(entry.created_at, timezone)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </section>
    </div>
  )
}
