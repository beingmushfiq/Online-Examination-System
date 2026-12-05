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
    {
      label: 'Overview',
      mobileLabel: 'Home',
      to: '/student',
      primaryMobile: true,
      icon: <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    {
      label: 'Examinations',
      mobileLabel: 'Exams',
      to: '/student/exams',
      primaryMobile: true,
      icon: <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    {
      label: 'Results & History',
      mobileLabel: 'Results',
      to: '/student/results',
      primaryMobile: true,
      icon: <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    {
      label: 'Notifications',
      mobileLabel: 'Alerts',
      to: '/student/notifications',
      primaryMobile: true,
      icon: <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />,
      badge: unreadCount > 0 ? String(unreadCount) : undefined,
    },
    {
      label: 'Account & Security',
      mobileLabel: 'Account',
      to: '/account/security',
      primaryMobile: true,
      icon: <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
  ]

  return (
    <WorkspaceLayout workspaceName="Student Portal" workspaceBadge="Student" navItems={studentNav}>
      <Outlet />
    </WorkspaceLayout>
  )
}
