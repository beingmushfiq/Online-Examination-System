import { BookMarked, FileSpreadsheet, LayoutDashboard, Shield, Users } from 'lucide-react'
import { Outlet } from 'react-router'
import { WorkspaceLayout } from '@/components/layout/WorkspaceLayout'
import type { NavItem } from '@/components/layout/WorkspaceLayout'

const adminNav: NavItem[] = [
  { label: 'Overview', to: '/admin', icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> },
  {
    label: 'Question Bank',
    to: '/admin/questions',
    icon: <BookMarked className="h-4 w-4" aria-hidden="true" />,
    badge: 'Phase 3',
  },
  {
    label: 'Examinations',
    to: '/admin/exams',
    icon: <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />,
    badge: 'Phase 3',
  },
  {
    label: 'Students & Results',
    to: '/admin/results',
    icon: <Users className="h-4 w-4" aria-hidden="true" />,
    badge: 'Phase 3',
  },
  { label: 'Account & Security', to: '/account/security', icon: <Shield className="h-4 w-4" aria-hidden="true" /> },
]

export function AdminShell() {
  return (
    <WorkspaceLayout workspaceName="Admin Studio" workspaceBadge="Admin" navItems={adminNav}>
      <Outlet />
    </WorkspaceLayout>
  )
}
