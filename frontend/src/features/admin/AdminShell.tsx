import {
  Activity,
  Award,
  BookMarked,
  FileSpreadsheet,
  LayoutDashboard,
  ServerCog,
  Shield,
  Users,
} from 'lucide-react'
import { Outlet } from 'react-router'
import { WorkspaceLayout } from '@/components/layout/WorkspaceLayout'
import type { NavItem } from '@/components/layout/WorkspaceLayout'

const adminNav: NavItem[] = [
  { label: 'Overview', to: '/admin', icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> },
  {
    label: 'Question Bank',
    to: '/admin/questions',
    icon: <BookMarked className="h-4 w-4" aria-hidden="true" />,
  },
  {
    label: 'Examinations',
    to: '/admin/exams',
    icon: <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />,
  },
  {
    label: 'Results',
    to: '/admin/results',
    icon: <Award className="h-4 w-4" aria-hidden="true" />,
  },
  {
    label: 'Students & Admins',
    to: '/admin/users',
    icon: <Users className="h-4 w-4" aria-hidden="true" />,
  },
  {
    label: 'Audit Logs',
    to: '/admin/audit-logs',
    icon: <Activity className="h-4 w-4" aria-hidden="true" />,
  },
  {
    label: 'Operations',
    to: '/admin/ops',
    icon: <ServerCog className="h-4 w-4" aria-hidden="true" />,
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
