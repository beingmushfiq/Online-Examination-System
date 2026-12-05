import { useQuery } from '@tanstack/react-query'
import { Bell, BookOpen, ClipboardCheck, LayoutDashboard, Shield } from 'lucide-react'
import { Outlet } from 'react-router'
import { WorkspaceLayout } from '@/components/layout/WorkspaceLayout'
import type { NavItem } from '@/components/layout/WorkspaceLayout'
import { queryKeys } from '@/lib/query/keys'
import { studentApi } from './api'

export function StudentShell() {
  const notificationsQuery = useQuery({
    queryKey: queryKeys.student.notifications,
    queryFn: ({ signal }) => studentApi.listNotifications(signal),
    staleTime: 30_000,
  })

  const unreadCount = notificationsQuery.data?.unread_count ?? 0

  const studentNav: NavItem[] = [
    { label: 'Overview', to: '/student', icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> },
    {
      label: 'Examinations',
      to: '/student/exams',
      icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
    },
    {
      label: 'Results & History',
      to: '/student/results',
      icon: <ClipboardCheck className="h-4 w-4" aria-hidden="true" />,
    },
    {
      label: 'Notifications',
      to: '/student/notifications',
      icon: <Bell className="h-4 w-4" aria-hidden="true" />,
      badge: unreadCount > 0 ? String(unreadCount) : undefined,
    },
    { label: 'Account & Security', to: '/account/security', icon: <Shield className="h-4 w-4" aria-hidden="true" /> },
  ]

  return (
    <WorkspaceLayout workspaceName="Student Portal" workspaceBadge="Student" navItems={studentNav}>
      <Outlet />
    </WorkspaceLayout>
  )
}
