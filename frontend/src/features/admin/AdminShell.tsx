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
  {
    label: 'Overview',
    mobileLabel: 'Overview',
    to: '/admin',
    primaryMobile: true,
    icon: <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  {
    label: 'Question Bank',
    mobileLabel: 'Questions',
    to: '/admin/questions',
    primaryMobile: true,
    icon: <BookMarked className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  {
    label: 'Examinations',
    mobileLabel: 'Exams',
    to: '/admin/exams',
    primaryMobile: true,
    icon: <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  {
    label: 'Results',
    mobileLabel: 'Results',
    to: '/admin/results',
    primaryMobile: true,
    icon: <Award className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  {
    label: 'Students & Admins',
    mobileLabel: 'Users',
    to: '/admin/users',
    icon: <Users className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  {
    label: 'Audit Logs',
    mobileLabel: 'Audit',
    to: '/admin/audit-logs',
    icon: <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  {
    label: 'Operations',
    mobileLabel: 'Ops',
    to: '/admin/ops',
    icon: <ServerCog className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  {
    label: 'Account & Security',
    mobileLabel: 'Account',
    to: '/account/security',
    icon: <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
]

export function AdminShell() {
  return (
    <WorkspaceLayout workspaceName="Admin Studio" workspaceBadge="Admin" navItems={adminNav}>
      <Outlet />
    </WorkspaceLayout>
  )
}
