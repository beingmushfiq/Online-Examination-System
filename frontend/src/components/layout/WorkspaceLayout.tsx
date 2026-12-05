import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ChevronDown, LogOut, Menu, Shield, User, X } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import {
  Badge,
  Button,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui'
import { useCurrentUser, useLogout } from '@/features/auth/useAuth'
import { cn } from '@/lib/cn'
import { ThemePreferenceSelector, ThemeToggle } from '@/lib/theme/theme'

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
  const location = useLocation()
  const reducedMotion = useReducedMotion()

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => navigate('/login', { replace: true }),
    })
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
                  'relative flex items-center justify-between gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'text-accent'
                    : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="workspace-nav-pill"
                      aria-hidden="true"
                      transition={
                        reducedMotion
                          ? { duration: 0.01 }
                          : { type: 'spring', stiffness: 460, damping: 36 }
                      }
                      className="absolute inset-0 rounded-md bg-accent-soft"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.badge && (
                    <Badge tone="neutral" className="relative z-10">
                      {item.badge}
                    </Badge>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-border text-xs text-ink-muted">
          <p className="font-mono truncate">{user?.email}</p>
        </div>
      </aside>

      {/* Accessible Focus-Trapped Mobile Navigation Drawer */}
      <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/35 backdrop-blur-[2px] oes-animate-fade lg:hidden" />
          <DialogPrimitive.Content
            aria-label={`${workspaceName} navigation drawer`}
            className="fixed inset-y-0 left-0 z-50 w-68 max-w-[82vw] bg-surface border-r border-border shadow-md flex flex-col lg:hidden focus:outline-none oes-animate-fade"
          >
            <div className="h-16 px-4 flex items-center justify-between border-b border-border">
              <DialogPrimitive.Title className="text-sm font-semibold text-ink">
                {workspaceName}
              </DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <Button variant="ghost" size="sm" aria-label="Close menu">
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </DialogPrimitive.Close>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/student' || item.to === '/admin'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center justify-between gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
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
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 border-b border-border bg-surface/95 backdrop-blur-xs sticky top-0 z-20 flex items-center justify-between gap-4">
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
              <DropdownContent className="w-60">
                <DropdownItem onSelect={() => navigate('/account/security')}>
                  <Shield className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  Account & Security
                </DropdownItem>
                <DropdownItem onSelect={() => navigate(user?.role === 'admin' ? '/admin' : '/student')}>
                  <User className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  Dashboard
                </DropdownItem>
                <DropdownSeparator />
                <div className="px-2 py-1.5 space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle px-0.5">
                    Appearance
                  </p>
                  <ThemePreferenceSelector compact />
                </div>
                <DropdownSeparator />
                <DropdownItem danger onSelect={handleLogout}>
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </DropdownItem>
              </DropdownContent>
            </Dropdown>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-8 max-w-6xl w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  )
}
