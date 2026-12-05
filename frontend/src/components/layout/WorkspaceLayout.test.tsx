import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Award, BookMarked, FileSpreadsheet, LayoutDashboard, ServerCog, Shield } from 'lucide-react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WorkspaceLayout } from './WorkspaceLayout'
import type { NavItem } from './WorkspaceLayout'

vi.mock('@/features/auth/useAuth', () => ({
  useCurrentUser: () => ({
    data: {
      id: '01ADMIN001',
      name: 'Super Admin',
      email: 'admin@gmail.com',
      role: 'admin',
      status: 'active',
    },
  }),
  useLogout: () => ({
    mutate: vi.fn(),
  }),
}))

vi.mock('@/lib/theme/theme', () => ({
  ThemeToggle: () => <button type="button">Theme</button>,
  ThemePreferenceSelector: () => <div>Theme selector</div>,
}))

const SAMPLE_NAV: NavItem[] = [
  { label: 'Overview', mobileLabel: 'Overview', to: '/admin', primaryMobile: true, icon: <LayoutDashboard className="h-4 w-4" /> },
  { label: 'Question Bank', mobileLabel: 'Questions', to: '/admin/questions', primaryMobile: true, icon: <BookMarked className="h-4 w-4" /> },
  { label: 'Examinations', mobileLabel: 'Exams', to: '/admin/exams', primaryMobile: true, icon: <FileSpreadsheet className="h-4 w-4" /> },
  { label: 'Results', mobileLabel: 'Results', to: '/admin/results', primaryMobile: true, icon: <Award className="h-4 w-4" /> },
  { label: 'Operations', mobileLabel: 'Ops', to: '/admin/ops', icon: <ServerCog className="h-4 w-4" /> },
  { label: 'Account & Security', mobileLabel: 'Account', to: '/account/security', icon: <Shield className="h-4 w-4" /> },
]

function renderWorkspace(initialRoute = '/admin') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <WorkspaceLayout workspaceName="Admin Studio" workspaceBadge="Admin" navItems={SAMPLE_NAV}>
          <div>Workspace Content</div>
        </WorkspaceLayout>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('WorkspaceLayout responsive navigation', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('toggles desktop sidebar collapse and persists preference in localStorage', async () => {
    const user = userEvent.setup()
    renderWorkspace('/admin/questions')

    const collapseBtn = screen.getByRole('button', { name: 'Collapse sidebar' })
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true')

    await user.click(collapseBtn)

    const expandBtn = screen.getByRole('button', { name: 'Expand sidebar' })
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false')
    expect(window.localStorage.getItem('oes:sidebar-collapsed')).toBe('1')
  })

  it('renders mobile bottom navbar with primary tabs and More overflow drawer', async () => {
    const user = userEvent.setup()
    renderWorkspace('/admin')

    const mobileNav = screen.getByRole('navigation', { name: 'Mobile bottom navigation' })
    expect(mobileNav).toHaveTextContent('Questions')
    expect(mobileNav).toHaveTextContent('More')
    expect(mobileNav).not.toHaveTextContent('Operations')

    await user.click(screen.getByRole('button', { name: 'More navigation options' }))

    const drawer = screen.getByRole('dialog', { name: 'Admin Studio' })
    expect(drawer).toHaveTextContent('Operations')
    expect(drawer).toHaveTextContent('Account & Security')
  })
})
