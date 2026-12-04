import { createBrowserRouter, Link, Navigate } from 'react-router'
import { Button, EmptyState, ErrorState } from '@/components/ui'
import { AccountSecurityPage } from '@/features/account/AccountSecurityPage'
import { AdminDashboardPage } from '@/features/admin/AdminDashboardPage'
import { AdminShell } from '@/features/admin/AdminShell'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { MfaChallengePage } from '@/features/auth/MfaChallengePage'
import { MfaEnrollPage } from '@/features/auth/MfaEnrollPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { UiGalleryPage } from '@/features/dev/UiGalleryPage'
import { LandingPage } from '@/features/public/LandingPage'
import { StudentDashboardPage } from '@/features/student/StudentDashboardPage'
import { StudentShell } from '@/features/student/StudentShell'
import { GuestOnly, RequireAuth, RequireRole } from './guards'

function ComingInLaterPhase({ title, phase }: { title: string; phase: number }) {
  return (
    <EmptyState
      title={`${title} — Scheduled for Phase ${phase}`}
      description="This module is part of the approved implementation roadmap and will connect directly to the Laravel backend once Phase 2 endpoints are built."
    />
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
        <div className="min-h-screen bg-canvas py-10 px-4 sm:px-8">
          <AccountSecurityPage />
        </div>
      </RequireAuth>
    ),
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
      { index: true, element: <StudentDashboardPage /> },
      { path: 'exams', element: <ComingInLaterPhase title="Examination Catalogue" phase={4} /> },
      { path: 'results', element: <ComingInLaterPhase title="Results & Attempt History" phase={4} /> },
    ],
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
      { index: true, element: <AdminDashboardPage /> },
      { path: 'questions', element: <ComingInLaterPhase title="Question Bank" phase={3} /> },
      { path: 'exams', element: <ComingInLaterPhase title="Examination Builder" phase={3} /> },
      { path: 'results', element: <ComingInLaterPhase title="Student Results & Accounts" phase={3} /> },
    ],
  },
  ...(import.meta.env.DEV ? [{ path: '/_ui', element: <UiGalleryPage /> }] : []),
  { path: '/dashboard', element: <Navigate to="/student" replace /> },
  { path: '*', element: <NotFoundPage /> },
])
