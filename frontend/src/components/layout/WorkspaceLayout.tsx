import { ChevronDown, LogOut, Menu, Shield, User, X } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router'
import { Badge, Button, Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from '@/components/ui'
import { useCurrentUser, useLogout } from '@/features/auth/useAuth'
import { cn } from '@/lib/cn'
import { ThemeToggle } from '@/lib/theme/theme'

export interface NavItem {
  label: string
  to: string
  icon: ReactNode
  badge?: string
}

export interface WorkspaceLayoutProps {
  workspaceName: string
  workspaceBadge: string
  navItems: NavItem[]
  children: ReactNode
}

export function WorkspaceLayout({
  workspaceName,
  workspaceBadge,
  navItems,
  children,
}: WorkspaceLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { data: user } = useCurrentUser()
  const logout = useLogout()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout.mutateAsync()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-border bg-surface shrink-0">
        <div className="h-16 px-5 flex items-center justify-between border-b border-border">
          <Link to={user?.role === 'admin' ? '/admin' : '/student'} className="flex items-center gap-2.5">
            <span className="h-7 w-7 rounded-md bg-ink text-surface font-serif text-sm flex items-center justify-center">
              O
            </span>
            <span className="text-sm font-semibold tracking-tight text-ink">{workspaceName}</span>
          </Link>
          <Badge tone={user?.role === 'admin' ? 'accent' : 'neutral'}>{workspaceBadge}</Badge>
        </div>

        <nav aria-label={`${workspaceName} navigation`} className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/student' || item.to === '/admin'}
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-accent-soft text-accent'
                    : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                )
              }
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.badge && <Badge tone="neutral">{item.badge}</Badge>}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-border text-xs text-ink-muted">
          <p className="font-mono truncate">{user?.email}</p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="fixed inset-0 bg-ink/30"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-surface border-r border-border flex flex-col">
            <div className="h-16 px-4 flex items-center justify-between border-b border-border">
              <span className="text-sm font-semibold text-ink">{workspaceName}</span>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Close menu"
                onClick={() => setMobileOpen(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/student' || item.to === '/admin'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-accent-soft text-accent'
                        : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                    )
                  }
                >
                  {item.icon}
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 border-b border-border bg-surface flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              className="lg:hidden"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </Button>
            <span className="text-sm font-medium text-ink-muted hidden sm:inline">
              Online Examination System
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Dropdown>
            <DropdownTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <span className="h-6 w-6 rounded-full bg-accent-soft text-accent text-xs font-semibold flex items-center justify-center">
                  {user?.name?.charAt(0).toUpperCase() ?? 'U'}
                </span>
                <span className="max-w-36 truncate">{user?.name ?? 'Account'}</span>
                <ChevronDown className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              </button>
            </DropdownTrigger>
            <DropdownContent>
              <DropdownItem onSelect={() => navigate('/account/security')}>
                <Shield className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                Account & Security
              </DropdownItem>
              <DropdownItem onSelect={() => navigate(user?.role === 'admin' ? '/admin' : '/student')}>
                <User className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                Dashboard
              </DropdownItem>
              <DropdownSeparator />
              <DropdownItem danger onSelect={handleLogout}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </DropdownItem>
            </DropdownContent>
          </Dropdown>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  )
}
