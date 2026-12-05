import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'

const DEFAULT_TITLE = 'Online Examination System — Dependable Academic Assessment Platform'

const exactTitles: Record<string, string> = {
  '/': DEFAULT_TITLE,
  '/login': 'Sign In — Online Examination System',
  '/register': 'Student Registration — Online Examination System',
  '/forgot-password': 'Forgot Password — Online Examination System',
  '/reset-password': 'Reset Password — Online Examination System',
  '/mfa-challenge': 'Two-Factor Verification — Online Examination System',
  '/account/mfa-enroll': 'Two-Factor Setup — Online Examination System',
  '/account/security': 'Account & Security — Online Examination System',
  '/student': 'Student Portal — Online Examination System',
  '/student/exams': 'Examinations — Student Portal · OES',
  '/student/results': 'Results & History — Student Portal · OES',
  '/student/notifications': 'Notifications — Student Portal · OES',
  '/admin': 'Admin Studio — Online Examination System',
  '/admin/questions': 'Question Bank — Admin Studio · OES',
  '/admin/exams': 'Examinations — Admin Studio · OES',
  '/admin/exams/new': 'New Examination — Admin Studio · OES',
  '/admin/results': 'Student Results — Admin Studio · OES',
  '/admin/users': 'Students & Admins — Admin Studio · OES',
  '/admin/audit-logs': 'Audit Logs — Admin Studio · OES',
  '/admin/ops': 'Operations & Settings — Admin Studio · OES',
}

export function resolveRouteTitle(pathname: string): string {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (exactTitles[normalized]) {
    return exactTitles[normalized]
  }
  if (normalized.startsWith('/student/attempts/')) {
    return 'Active Examination — Student Portal · OES'
  }
  if (normalized.startsWith('/student/exams/')) {
    return 'Examination Briefing — Student Portal · OES'
  }
  if (normalized.startsWith('/student/results/')) {
    return 'Examination Transcript — Student Portal · OES'
  }
  if (/^\/admin\/exams\/[^/]+\/builder$/.test(normalized)) {
    return 'Exam Builder — Admin Studio · OES'
  }
  if (/^\/admin\/exams\/[^/]+\/analytics$/.test(normalized)) {
    return 'Examination Analytics — Admin Studio · OES'
  }
  if (/^\/admin\/users\/students\/[^/]+$/.test(normalized)) {
    return 'Student Overview — Admin Studio · OES'
  }
  return 'Page Not Found — Online Examination System'
}

export function RootRouteFrame() {
  const { pathname } = useLocation()

  useEffect(() => {
    document.title = resolveRouteTitle(pathname)
  }, [pathname])

  return <Outlet />
}
