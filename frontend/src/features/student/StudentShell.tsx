import { BookOpen, ClipboardCheck, LayoutDashboard, Shield } from 'lucide-react'
import { Outlet } from 'react-router'
import { WorkspaceLayout } from '@/components/layout/WorkspaceLayout'
import type { NavItem } from '@/components/layout/WorkspaceLayout'

const studentNav: NavItem[] = [
  { label: 'Overview', to: '/student', icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> },
  {
    label: 'Examinations',
    to: '/student/exams',
    icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
    badge: 'Phase 4',
  },
  {
    label: 'Results & History',
    to: '/student/results',
    icon: <ClipboardCheck className="h-4 w-4" aria-hidden="true" />,
    badge: 'Phase 4',
  },
  { label: 'Account & Security', to: '/account/security', icon: <Shield className="h-4 w-4" aria-hidden="true" /> },
]

export function StudentShell() {
  return (
    <WorkspaceLayout workspaceName="Student Portal" workspaceBadge="Student" navItems={studentNav}>
      <Outlet />
    </WorkspaceLayout>
  )
}
