import * as DialogPrimitive from '@radix-ui/react-dialog'
import {
  ChevronDown,
  Home,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  User,
  X,
} from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import {
  Badge,
  BrandLogo,
  Button,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
  Tooltip,
  TooltipProvider,
} from '@/components/ui'
import { useCurrentUser, useLogout } from '@/features/auth/useAuth'
import { cn } from '@/lib/cn'
import { ThemePreferenceSelector, ThemeToggle } from '@/lib/theme/theme'

const SIDEBAR_STORAGE_KEY = 'oes:sidebar-collapsed'

function readSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function writeSidebarCollapsed(collapsed: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0')
  } catch {
    // Ignore storage access errors in restricted browser contexts.
  }
}

function isNavItemActive(pathname: string, to: string): boolean {
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (to === '/student' || to === '/admin') {
    return normalizedPath === to
  }
  return normalizedPath === to || normalizedPath.startsWith(`${to}/`)
}

export interface NavItem {
  label: string
  mobileLabel?: string
  to: string
  icon: ReactNode
  badge?: string
  primaryMobile?: boolean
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readSidebarCollapsed)
  const { data: user } = useCurrentUser()
  const logout = useLogout()
  const navigate = useNavigate()
  const location = useLocation()
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      writeSidebarCollapsed(next)
      return next
    })
  }

  const handleLogout = () => {
    setMobileOpen(false)
    logout.mutate(undefined, {
      onSuccess: () => navigate('/login', { replace: true }),
    })
  }

  const workspaceHome = user?.role === 'admin' ? '/admin' : '/student'

  const activeNavItem = useMemo(() => {
    return navItems.find((item) => isNavItemActive(location.pathname, item.to))
  }, [location.pathname, navItems])

  const { bottomPrimaryItems, overflowItems } = useMemo(() => {
    if (navItems.length <= 5) {
      return { bottomPrimaryItems: navItems, overflowItems: [] as NavItem[] }
    }
    const flagged = navItems.filter((item) => item.primaryMobile)
    const primary = (flagged.length > 0 ? flagged : navItems).slice(0, 4)
    const primaryTargets = new Set(primary.map((item) => item.to))
    return {
      bottomPrimaryItems: primary,
      overflowItems: navItems.filter((item) => !primaryTargets.has(item.to)),
    }
  }, [navItems])

  const hasOverflow = overflowItems.length > 0
  const isOverflowActive = useMemo(
    () => overflowItems.some((item) => isNavItemActive(location.pathname, item.to)),
    [location.pathname, overflowItems],
  )
  const mobileBottomGridCols =
    bottomPrimaryItems.length + (hasOverflow ? 1 : 0) <= 4 ? 'grid-cols-4' : 'grid-cols-5'

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col lg:flex-row">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex lg:flex-col sticky top-0 h-screen border-r border-border bg-surface shrink-0 transition-[width] duration-200 ease-out',
          sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-64',
        )}
      >
        <div
          className={cn(
            'h-16 flex items-center border-b border-border shrink-0',
            sidebarCollapsed ? 'px-2 justify-center' : 'px-5 justify-between gap-2',
          )}
        >
          <TooltipProvider>
            {sidebarCollapsed ? (
              <Tooltip content={`${workspaceName} · ${workspaceBadge}`} side="right">
                <span className="inline-flex">
                  <Link
                    to={workspaceHome}
                    aria-label={workspaceName}
                    className="inline-flex items-center justify-center rounded-md p-1.5 hover:bg-surface-subtle transition-colors"
                  >
                    <BrandLogo size="sm" />
                  </Link>
                </span>
              </Tooltip>
            ) : (
              <>
                <Link to={workspaceHome} className="flex items-center gap-2.5 min-w-0">
                  <BrandLogo size="sm" />
                  <span className="text-sm font-semibold tracking-tight text-ink truncate">
                    {workspaceName}
                  </span>
                </Link>
                <Badge tone={user?.role === 'admin' ? 'accent' : 'neutral'}>{workspaceBadge}</Badge>
              </>
            )}
          </TooltipProvider>
        </div>

        <TooltipProvider>
          <nav
            aria-label={`${workspaceName} navigation`}
            className={cn('flex-1 py-4 space-y-1 overflow-y-auto', sidebarCollapsed ? 'px-2' : 'px-3')}
          >
            {navItems.map((item) => {
              const navLinkNode = (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/student' || item.to === '/admin'}
                  aria-label={item.label}
                  className={({ isActive }) =>
                    cn(
                      'relative flex items-center rounded-md text-sm font-medium transition-colors',
                      sidebarCollapsed
                        ? 'justify-center px-2 py-2.5'
                        : 'justify-between gap-2.5 px-3 py-2',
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
                      <span
                        className={cn(
                          'relative z-10 flex items-center',
                          sidebarCollapsed ? 'justify-center' : 'gap-2.5 min-w-0',
                        )}
                      >
                        {item.icon}
                        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {item.badge && !sidebarCollapsed && (
                        <Badge tone="neutral" className="relative z-10 shrink-0">
                          {item.badge}
                        </Badge>
                      )}
                      {item.badge && sidebarCollapsed && (
                        <span
                          aria-label={`${item.badge} unread`}
                          className="absolute top-1 right-1.5 z-10 min-w-4 h-4 px-1 rounded-full bg-accent text-white text-[10px] font-semibold flex items-center justify-center leading-none"
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              )

              if (sidebarCollapsed) {
                return (
                  <Tooltip
                    key={item.to}
                    content={item.badge ? `${item.label} (${item.badge})` : item.label}
                    side="right"
                  >
                    <div className="w-full">{navLinkNode}</div>
                  </Tooltip>
                )
              }

              return navLinkNode
            })}
          </nav>
        </TooltipProvider>

        <div className={cn('border-t border-border shrink-0', sidebarCollapsed ? 'p-3' : 'p-4')}>
          <TooltipProvider>
            {sidebarCollapsed ? (
              <Tooltip
                content={`${user?.name ?? 'User'}${user?.email ? ` · ${user.email}` : ''}`}
                side="right"
              >
                <div className="mx-auto h-8 w-8 rounded-full bg-accent-soft text-accent text-xs font-semibold flex items-center justify-center">
                  {user?.name?.charAt(0).toUpperCase() ?? 'U'}
                </div>
              </Tooltip>
            ) : (
              <div className="space-y-0.5 text-xs">
                <p className="font-medium text-ink truncate">{user?.name ?? 'Account'}</p>
                <p className="font-mono text-ink-muted truncate">{user?.email}</p>
              </div>
            )}
          </TooltipProvider>
        </div>
      </aside>

      {/* Accessible Focus-Trapped Mobile Navigation Drawer */}
      <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/35 backdrop-blur-[2px] oes-animate-fade lg:hidden" />
          <DialogPrimitive.Content
            aria-label={`${workspaceName} navigation drawer`}
            className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-surface border-r border-border shadow-md flex flex-col lg:hidden focus:outline-none oes-animate-fade"
          >
            <div className="h-16 px-4 flex items-center justify-between gap-2 border-b border-border shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <BrandLogo size="sm" />
                <DialogPrimitive.Title className="text-sm font-semibold text-ink truncate">
                  {workspaceName}
                </DialogPrimitive.Title>
                <Badge tone={user?.role === 'admin' ? 'accent' : 'neutral'}>{workspaceBadge}</Badge>
              </div>
              <DialogPrimitive.Close asChild>
                <Button variant="ghost" size="sm" aria-label="Close menu">
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </DialogPrimitive.Close>
            </div>
            <nav aria-label="Mobile drawer navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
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
                  <span className="flex items-center gap-2.5 min-w-0">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && <Badge tone="neutral">{item.badge}</Badge>}
                </NavLink>
              ))}
            </nav>
            <div className="p-4 border-t border-border space-y-3 shrink-0">
              <div className="text-xs space-y-0.5">
                <p className="font-medium text-ink truncate">{user?.name ?? 'Account'}</p>
                <p className="font-mono text-ink-muted truncate">{user?.email}</p>
              </div>
              <Button variant="secondary" size="sm" className="w-full" onClick={handleLogout}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 border-b border-border bg-surface/95 backdrop-blur-xs sticky top-0 z-20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              variant="ghost"
              size="sm"
              className="lg:hidden shrink-0"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </Button>
            <div className="hidden lg:flex items-center shrink-0">
              <Button
                variant="ghost"
                size="sm"
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                aria-expanded={!sidebarCollapsed}
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                onClick={toggleSidebar}
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            </div>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <Link
                to={workspaceHome}
                className="text-ink-muted hover:text-ink transition-colors hidden sm:inline truncate"
              >
                {workspaceName}
              </Link>
              <span aria-hidden="true" className="text-ink-subtle hidden sm:inline">
                /
              </span>
              <span className="font-medium text-ink truncate">
                {activeNavItem?.label ?? workspaceName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <Dropdown>
              <DropdownTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 sm:px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                >
                  <span
                    aria-hidden="true"
                    className="h-6 w-6 rounded-full bg-accent-soft text-accent text-xs font-semibold flex items-center justify-center shrink-0"
                  >
                    {user?.name?.charAt(0).toUpperCase() ?? 'U'}
                  </span>
                  <span className="sr-only sm:not-sr-only sm:max-w-36 sm:truncate">
                    {user?.name ?? 'Account'}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-ink-muted shrink-0" aria-hidden="true" />
                </button>
              </DropdownTrigger>
              <DropdownContent className="w-64">
                <div className="px-3 py-2 border-b border-border mb-1 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink truncate">{user?.name ?? 'Account'}</p>
                    <p className="text-[11px] font-mono text-ink-muted truncate">{user?.email}</p>
                  </div>
                  <Badge tone={user?.role === 'admin' ? 'accent' : 'neutral'}>{workspaceBadge}</Badge>
                </div>
                <DropdownItem onSelect={() => navigate(workspaceHome)}>
                  <User className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  Dashboard
                </DropdownItem>
                <DropdownItem onSelect={() => navigate('/account/security')}>
                  <Shield className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  Account & Security
                </DropdownItem>
                <DropdownItem onSelect={() => navigate('/')}>
                  <Home className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  Public Home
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

        <main className="flex-1 px-4 sm:px-8 pt-6 pb-24 sm:pt-8 lg:pb-10 max-w-6xl w-full mx-auto min-w-0">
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

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur-md shadow-xs"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className={cn('grid h-16 px-1 gap-0.5', mobileBottomGridCols)}>
          {bottomPrimaryItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/student' || item.to === '/admin'}
              className={({ isActive }) =>
                cn(
                  'relative my-1 min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-md px-1 text-[11px] font-medium transition-colors',
                  isActive
                    ? 'bg-accent-soft text-accent'
                    : 'text-ink-muted hover:text-ink hover:bg-surface-subtle',
                )
              }
            >
              <span className="relative inline-flex items-center justify-center">
                {item.icon}
                {item.badge && (
                  <span
                    aria-label={`${item.badge} unread`}
                    className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-accent text-white text-[10px] font-semibold flex items-center justify-center leading-none"
                  >
                    {item.badge}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full leading-none">{item.mobileLabel ?? item.label}</span>
            </NavLink>
          ))}

          {hasOverflow && (
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="More navigation options"
              aria-expanded={mobileOpen}
              className={cn(
                'my-1 min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-md px-1 text-[11px] font-medium transition-colors cursor-pointer',
                isOverflowActive || mobileOpen
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-subtle',
              )}
            >
              <MoreHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full leading-none">More</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  )
}
