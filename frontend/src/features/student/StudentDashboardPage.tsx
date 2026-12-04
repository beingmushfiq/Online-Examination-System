import { BookOpen, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'
import { Badge, Button, Card, CardBody, EmptyState, PageHeader } from '@/components/ui'
import { useCurrentUser } from '@/features/auth/useAuth'
import { formatDateTime } from '@/lib/time/format'

export function StudentDashboardPage() {
  const { data: user } = useCurrentUser()

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${user?.name ?? 'Student'}`}
        description="Your authenticated Student Portal workspace. Examination catalogue, active exam delivery, and attempt history connect in Phase 4."
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardBody className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Account Status</p>
            <div className="flex items-center gap-2 pt-1">
              <Badge tone="success">{user?.status ?? 'active'}</Badge>
              <span className="font-mono text-xs text-ink-subtle">{user?.id}</span>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Display Timezone</p>
            <p className="text-base font-semibold font-mono text-ink pt-1">
              {user?.display_timezone ?? 'Asia/Dhaka'}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Last Sign-In</p>
            <p className="text-sm font-medium text-ink pt-1">
              {formatDateTime(user?.last_login_at, user?.display_timezone)}
            </p>
          </CardBody>
        </Card>
      </div>

      <EmptyState
        icon={<BookOpen className="h-5 w-5" />}
        title="Examination Catalogue Arriving in Phase 4"
        description="No placeholder statistics are shown. Once Phase 2 backend examination endpoints and Phase 4 Student Portal views are built, your live available exams and attempt history will appear here."
        action={
          <Link to="/account/security">
            <Button variant="secondary" size="sm">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Review account security
            </Button>
          </Link>
        }
      />
    </div>
  )
}
