import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpen, Clock, Play, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import {
  Badge,
  Button,
  Card,
  CardBody,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
} from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { queryKeys } from '@/lib/query/keys'
import { formatDateTime } from '@/lib/time/format'
import { studentApi } from './api'
import type { AvailabilityState } from './api'

function availabilityTone(state: AvailabilityState): 'success' | 'warning' | 'neutral' | 'accent' {
  if (state === 'available') return 'success'
  if (state === 'upcoming') return 'accent'
  if (state === 'ended' || state === 'closed') return 'warning'
  return 'neutral'
}

export function StudentExamsPage() {
  const { data: user } = useCurrentUser()
  const timezone = user?.display_timezone ?? 'Asia/Dhaka'

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [availability, setAvailability] = useState('all')

  const filters = {
    page,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(availability !== 'all' ? { availability } : {}),
  }

  const examsQuery = useQuery({
    queryKey: queryKeys.student.exams(filters),
    queryFn: ({ signal }) => studentApi.listExams(filters, signal),
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Examination Catalogue"
        description="Browse published examinations, check scheduling windows and remaining attempts, and launch timed sessions."
      />

      <Card>
        <CardBody>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="relative md:col-span-2">
              <Search className="h-4 w-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Search examinations by title or topic…"
                className="pl-9"
                aria-label="Search examinations"
              />
            </div>

            <Select
              ariaLabel="Filter by availability"
              value={availability}
              onValueChange={(val) => {
                setAvailability(val)
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'All schedules' },
                { value: 'available', label: 'Open now' },
                { value: 'upcoming', label: 'Upcoming' },
                { value: 'ended', label: 'Ended / closed' },
              ]}
            />
          </div>
        </CardBody>
      </Card>

      {examsQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : examsQuery.error || !examsQuery.data ? (
        <ErrorState error={examsQuery.error} onRetry={() => void examsQuery.refetch()} />
      ) : examsQuery.data.items.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No examinations match your filters"
          description="Published examinations appear here once scheduled by an administrator."
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {examsQuery.data.items.map((exam) => (
              <Card key={exam.id} interactive className="flex flex-col justify-between">
                <CardBody className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <h2 className="text-lg font-medium text-ink">{exam.title}</h2>
                      {exam.description && (
                        <p className="text-sm text-ink-muted line-clamp-2">{exam.description}</p>
                      )}
                    </div>
                    <Badge tone={availabilityTone(exam.availability_state)}>
                      {exam.availability_state.replace('_', ' ')}
                    </Badge>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 rounded-md bg-surface-subtle p-3 text-xs border border-border">
                    <div>
                      <dt className="text-ink-muted">Duration &amp; Items</dt>
                      <dd className="font-mono font-medium text-ink mt-0.5 flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
                        {exam.duration_minutes}m · {exam.question_count} Qs
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Marks &amp; Quota</dt>
                      <dd className="font-mono font-medium text-ink mt-0.5">
                        {exam.total_marks} pts · {exam.attempts_used}/{exam.max_attempts} used
                      </dd>
                    </div>
                  </dl>

                  {(exam.available_from || exam.available_until) && (
                    <p className="text-xs text-ink-muted font-mono">
                      Window: {exam.available_from ? formatDateTime(exam.available_from, timezone) : 'Open'} →{' '}
                      {exam.available_until ? formatDateTime(exam.available_until, timezone) : 'No end limit'}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
                    <span className="text-xs text-ink-muted">
                      {exam.negative_marking_enabled ? 'Negative marking enabled' : 'Standard positive scoring'}
                    </span>

                    {exam.active_attempt_id ? (
                      <Link to={`/student/attempts/${exam.active_attempt_id}`}>
                        <Button size="sm">
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Resume Attempt
                        </Button>
                      </Link>
                    ) : (
                      <Link to={`/student/exams/${exam.id}`}>
                        <Button variant={exam.can_start ? 'primary' : 'secondary'} size="sm">
                          Instructions &amp; Start
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </Link>
                    )}
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>

          <Pagination
            page={examsQuery.data.pagination.current_page}
            lastPage={examsQuery.data.pagination.last_page}
            total={examsQuery.data.pagination.total}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  )
}
