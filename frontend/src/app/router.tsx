import { lazy, Suspense } from 'react'
import { createBrowserRouter, Link, Navigate } from 'react-router'
import type { ReactNode } from 'react'
import { Button, ErrorState, Skeleton } from '@/components/ui'
import { AccountSecurityPage } from '@/features/account/AccountSecurityPage'
import { AccountShell } from '@/features/account/AccountShell'
import { AdminShell } from '@/features/admin/AdminShell'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { MfaChallengePage } from '@/features/auth/MfaChallengePage'
import { MfaEnrollPage } from '@/features/auth/MfaEnrollPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { UiGalleryPage } from '@/features/dev/UiGalleryPage'
import { LandingPage } from '@/features/public/LandingPage'
import { StudentShell } from '@/features/student/StudentShell'
import { GuestOnly, RequireAuth, RequireRole } from './guards'
import { RootRouteFrame } from './RouteTitleSync'

const StudentDashboardPage = lazy(() =>
  import('@/features/student/StudentDashboardPage').then((m) => ({ default: m.StudentDashboardPage })),
)
const StudentExamsPage = lazy(() =>
  import('@/features/student/StudentExamsPage').then((m) => ({ default: m.StudentExamsPage })),
)
const StudentExamDetailPage = lazy(() =>
  import('@/features/student/StudentExamDetailPage').then((m) => ({ default: m.StudentExamDetailPage })),
)
const StudentAttemptRunnerPage = lazy(() =>
  import('@/features/student/StudentAttemptRunnerPage').then((m) => ({ default: m.StudentAttemptRunnerPage })),
)
const StudentResultsPage = lazy(() =>
  import('@/features/student/StudentResultsPage').then((m) => ({ default: m.StudentResultsPage })),
)
const StudentResultDetailPage = lazy(() =>
  import('@/features/student/StudentResultDetailPage').then((m) => ({ default: m.StudentResultDetailPage })),
)
const StudentNotificationsPage = lazy(() =>
  import('@/features/student/StudentNotificationsPage').then((m) => ({ default: m.StudentNotificationsPage })),
)

const AdminDashboardPage = lazy(() =>
  import('@/features/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
)
const QuestionBankPage = lazy(() =>
  import('@/features/admin/QuestionBankPage').then((m) => ({ default: m.QuestionBankPage })),
)
const ExamsPage = lazy(() =>
  import('@/features/admin/ExamsPage').then((m) => ({ default: m.ExamsPage })),
)
const ExamBuilderPage = lazy(() =>
  import('@/features/admin/ExamBuilderPage').then((m) => ({ default: m.ExamBuilderPage })),
)
const ResultsPage = lazy(() =>
  import('@/features/admin/ResultsPage').then((m) => ({ default: m.ResultsPage })),
)
const UsersGovernancePage = lazy(() =>
  import('@/features/admin/UsersGovernancePage').then((m) => ({ default: m.UsersGovernancePage })),
)
const AdminStudentDetailPage = lazy(() =>
  import('@/features/admin/AdminStudentDetailPage').then((m) => ({ default: m.AdminStudentDetailPage })),
)
const AuditLogsPage = lazy(() =>
  import('@/features/admin/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })),
)
const ExamAnalyticsPage = lazy(() =>
  import('@/features/admin/ExamAnalyticsPage').then((m) => ({ default: m.ExamAnalyticsPage })),
)
const OperationsPage = lazy(() =>
  import('@/features/admin/OperationsPage').then((m) => ({ default: m.OperationsPage })),
)

function LazyRoute({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      {children}
    </Suspense>
  )
}

function NotFoundPage() {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
      <div className="max-w-md w-full">
        <ErrorState
          kind="not_found"
          title="Page not found"
          message="The address you requested does not match any screen in this application."
          action={
            <Link to="/">
              <Button size="sm">Return home</Button>
            </Link>
          }
        />
      </div>
    </div>
  )
}

export const router = createBrowserRouter([
  {
    element: <RootRouteFrame />,
    children: [
      { path: '/', element: <LandingPage /> },
  {
    path: '/login',
    element: (
      <GuestOnly>
        <LoginPage />
      </GuestOnly>
    ),
  },
  {
    path: '/register',
    element: (
      <GuestOnly>
        <RegisterPage />
      </GuestOnly>
    ),
  },
  {
    path: '/forgot-password',
    element: (
      <GuestOnly>
        <ForgotPasswordPage />
      </GuestOnly>
    ),
  },
  {
    path: '/reset-password',
    element: (
      <GuestOnly>
        <ResetPasswordPage />
      </GuestOnly>
    ),
  },
  { path: '/mfa-challenge', element: <MfaChallengePage /> },
  {
    path: '/account/mfa-enroll',
    element: (
      <RequireAuth>
        <MfaEnrollPage />
      </RequireAuth>
    ),
  },
  {
    path: '/account/security',
    element: (
      <RequireAuth>
        <AccountShell />
      </RequireAuth>
    ),
    children: [
      {
        index: true,
        element: <AccountSecurityPage />,
      },
    ],
  },
  {
    path: '/student',
    element: (
      <RequireAuth>
        <RequireRole allowedRole="student">
          <StudentShell />
        </RequireRole>
      </RequireAuth>
    ),
    children: [
      {
        index: true,
        element: (
          <LazyRoute>
            <StudentDashboardPage />
          </LazyRoute>
        ),
      },
      {
        path: 'exams',
        element: (
          <LazyRoute>
            <StudentExamsPage />
          </LazyRoute>
        ),
      },
      {
        path: 'exams/:examId',
        element: (
          <LazyRoute>
            <StudentExamDetailPage />
          </LazyRoute>
        ),
      },
      {
        path: 'results',
        element: (
          <LazyRoute>
            <StudentResultsPage />
          </LazyRoute>
        ),
      },
      {
        path: 'results/:resultId',
        element: (
          <LazyRoute>
            <StudentResultDetailPage />
          </LazyRoute>
        ),
      },
      {
        path: 'notifications',
        element: (
          <LazyRoute>
            <StudentNotificationsPage />
          </LazyRoute>
        ),
      },
    ],
  },
  {
    path: '/student/attempts/:attemptId',
    element: (
      <RequireAuth>
        <RequireRole allowedRole="student">
          <LazyRoute>
            <StudentAttemptRunnerPage />
          </LazyRoute>
        </RequireRole>
      </RequireAuth>
    ),
  },
  {
    path: '/admin',
    element: (
      <RequireAuth>
        <RequireRole allowedRole="admin">
          <AdminShell />
        </RequireRole>
      </RequireAuth>
    ),
    children: [
      {
        index: true,
        element: (
          <LazyRoute>
            <AdminDashboardPage />
          </LazyRoute>
        ),
      },
      {
        path: 'questions',
        element: (
          <LazyRoute>
            <QuestionBankPage />
          </LazyRoute>
        ),
      },
      {
        path: 'exams',
        element: (
          <LazyRoute>
            <ExamsPage />
          </LazyRoute>
        ),
      },
      {
        path: 'exams/new',
        element: (
          <LazyRoute>
            <ExamBuilderPage />
          </LazyRoute>
        ),
      },
      {
        path: 'exams/:examId/builder',
        element: (
          <LazyRoute>
            <ExamBuilderPage />
          </LazyRoute>
        ),
      },
      {
        path: 'exams/:examId/analytics',
        element: (
          <LazyRoute>
            <ExamAnalyticsPage />
          </LazyRoute>
        ),
      },
      {
        path: 'ops',
        element: (
          <LazyRoute>
            <OperationsPage />
          </LazyRoute>
        ),
      },
      {
        path: 'results',
        element: (
          <LazyRoute>
            <ResultsPage />
          </LazyRoute>
        ),
      },
      {
        path: 'users',
        element: (
          <LazyRoute>
            <UsersGovernancePage />
          </LazyRoute>
        ),
      },
      {
        path: 'users/students/:studentId',
        element: (
          <LazyRoute>
            <AdminStudentDetailPage />
          </LazyRoute>
        ),
      },
      {
        path: 'audit-logs',
        element: (
          <LazyRoute>
            <AuditLogsPage />
          </LazyRoute>
        ),
      },
    ],
  },
      ...(import.meta.env.DEV ? [{ path: '/_ui', element: <UiGalleryPage /> }] : []),
      { path: '/dashboard', element: <Navigate to="/student" replace /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
