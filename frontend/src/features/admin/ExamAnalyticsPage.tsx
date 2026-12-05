import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Award, BarChart3, CheckCircle2, Target } from 'lucide-react'
import { Link, useParams } from 'react-router'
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
import { useChartTheme } from '@/lib/charts/useChartTheme'
import { queryKeys } from '@/lib/query/keys'
import { formatPercentage } from '@/lib/time/format'
import { useIsCompactViewport } from '@/lib/ui/useIsCompactViewport'
import { adminApi } from './api'

export function ExamAnalyticsPage() {
  const { examId } = useParams<{ examId: string }>()
  const chartTheme = useChartTheme()
  const isCompact = useIsCompactViewport()

  const reportQuery = useQuery({
    queryKey: queryKeys.admin.examReport(examId ?? ''),
    queryFn: ({ signal }) => adminApi.getExamReport(examId!, signal),
    enabled: Boolean(examId),
  })

  if (reportQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Examination Analytics" description="Computing score metrics and item analysis…" />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-72" />
      </div>
    )
  }

  if (reportQuery.error || !reportQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Examination Analytics" description="Unable to load report." />
        <ErrorState error={reportQuery.error} onRetry={() => void reportQuery.refetch()} />
      </div>
    )
  }

  const { exam, summary, items } = reportQuery.data
  const chartData = items.map((item) => ({
    label: `Q${item.position}`,
    correct_rate: item.correct_rate ?? 0,
  }))
  const hasResponses = summary.total_results > 0

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${exam.title} — Analytics`}
        description={`Item-level facility rates, distractor spread, and score statistics (${exam.total_marks} total marks, pass ${exam.pass_marks}).`}
        actions={
          <Link to="/admin/exams">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Examinations
            </Button>
          </Link>
        }
      />

      <section aria-label="Examination summary statistics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs uppercase tracking-wider text-ink-muted">Evaluated Attempts</p>
            <p className="font-mono text-3xl font-semibold text-ink tabular-nums">
              <AnimatedNumber value={summary.total_results} />
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs uppercase tracking-wider text-ink-muted">Pass Rate</p>
            <p className="font-mono text-3xl font-semibold text-ink tabular-nums">
              {summary.pass_rate !== null ? (
                <AnimatedNumber value={summary.pass_rate} decimals={1} suffix="%" />
              ) : (
                '—'
              )}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs uppercase tracking-wider text-ink-muted">Average Score</p>
            <p className="font-mono text-3xl font-semibold text-ink tabular-nums">
              {summary.avg_score !== null ? `${summary.avg_score} / ${exam.total_marks}` : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs uppercase tracking-wider text-ink-muted">Median / High-Low</p>
            <p className="font-mono text-xl font-semibold text-ink tabular-nums pt-1">
              {summary.median_percentage !== null ? formatPercentage(summary.median_percentage) : '—'}
            </p>
            {summary.max_score !== null && (
              <p className="text-xs font-mono text-ink-muted">
                Range: {summary.min_score} – {summary.max_score}
              </p>
            )}
          </CardBody>
        </Card>
      </section>

      <Card>
        <CardHeader className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-medium text-ink">Question Facility Index (% Correct)</h2>
            <p className="text-xs text-ink-muted">Percentage of submitted candidates answering each item accurately.</p>
          </div>
          <BarChart3 className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
        </CardHeader>
        <CardBody>
          {!hasResponses || items.length === 0 ? (
            <EmptyState
              icon={<Award className="h-5 w-5" />}
              title="No submitted attempts yet"
              description="Per-question accuracy rates and distractor analytics will populate after students submit attempts."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: chartTheme.axis }} tickLine={false} axisLine={{ stroke: chartTheme.grid }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: chartTheme.axis }} tickLine={false} axisLine={false} />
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
                  <Bar dataKey="correct_rate" name="Correct %" fill={chartTheme.primary} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <h2 className="text-base font-medium text-ink">Item-Level Psychometric Breakdown</h2>
          </div>
          <CheckCircle2 className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
        </CardHeader>
        <CardBody className="p-0">
          {items.length === 0 ? (
            <div className="p-6 text-sm text-ink-muted">No questions present on the active version.</div>
          ) : isCompact ? (
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li key={item.position} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-ink">
                      <span className="font-mono text-xs text-ink-muted mr-1.5">Q{item.position}</span>
                      {item.question_text}
                    </p>
                    <Badge tone="neutral" className="shrink-0">
                      {item.difficulty}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono">
                    <span className="font-semibold text-ink">
                      Facility: {item.correct_rate !== null ? formatPercentage(item.correct_rate) : '—'} (
                      {item.correct_count}/{item.total_responses})
                    </span>
                    <span className="text-ink-muted">
                      D: {item.discrimination_index !== null ? item.discrimination_index.toFixed(2) : 'Need 4+'}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-ink-muted">
                    A:{item.option_distribution.A} · B:{item.option_distribution.B} · C:{item.option_distribution.C} · D:
                    {item.option_distribution.D}
                    {item.unanswered_count > 0 && ` · Blank:${item.unanswered_count}`}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>#</TableHeaderCell>
                  <TableHeaderCell>Question</TableHeaderCell>
                  <TableHeaderCell>Facility Rate</TableHeaderCell>
                  <TableHeaderCell>Discrimination</TableHeaderCell>
                  <TableHeaderCell>Distractor Spread</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.position}>
                    <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                      Q{item.position}
                    </TableCell>
                    <TableCell className="max-w-sm">
                      <p className="text-sm text-ink line-clamp-2">{item.question_text}</p>
                      <Badge tone="neutral" className="mt-1">
                        {item.difficulty}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold text-ink tabular-nums whitespace-nowrap">
                      {item.correct_rate !== null ? formatPercentage(item.correct_rate) : '—'}
                      <div className="font-normal text-ink-muted">
                        {item.correct_count}/{item.total_responses} correct
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink tabular-nums whitespace-nowrap">
                      {item.discrimination_index !== null ? item.discrimination_index.toFixed(2) : 'Need 4+'}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                      A:{item.option_distribution.A} · B:{item.option_distribution.B} · C:{item.option_distribution.C} · D:
                      {item.option_distribution.D}
                      {item.unanswered_count > 0 && ` · Blank:${item.unanswered_count}`}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
