import { useCurrentUser } from '@/features/auth/useAuth'
import { AdminShell } from '@/features/admin/AdminShell'
import { StudentShell } from '@/features/student/StudentShell'

export function AccountShell() {
  const { data: user } = useCurrentUser()

  if (user?.role === 'admin') {
    return <AdminShell />
  }
  return <StudentShell />
}
