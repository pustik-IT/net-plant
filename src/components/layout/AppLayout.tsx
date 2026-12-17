import { Suspense, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { PageLoader } from '@/components/ui/misc'
import { BookOpen, Calculator, ClipboardList, Building2, GitFork, Network, Radar, LayoutDashboard, LogOut, Menu, Moon, Radio, Server, Settings, Sun, Wifi, X } from 'lucide-react'
import { useAuth } from '@/features/auth/AuthProvider'
import { useTheme } from '@/stores/theme'
import { ROLE_LABEL } from '@/lib/constants'
import { cn } from '@/lib/utils'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/buildings', label: 'Gedung & Denah', icon: Building2 },
  { to: '/inventory', label: 'Inventaris', icon: Server },
  { to: '/topology', label: 'Topologi', icon: GitFork },
  { to: '/channels', label: 'Channel Planner', icon: Radio },
  { to: '/analyzer', label: 'WiFi Analyzer', icon: Radar },
  { to: '/ipam', label: 'IP & VLAN', icon: Network },
  { to: '/reports', label: 'Laporan', icon: ClipboardList },
  { to: '/cost', label: 'Estimasi Biaya', icon: Calculator },
  { to: '/models', label: 'Katalog Perangkat', icon: BookOpen },
  { to: '/settings', label: 'Pengaturan', icon: Settings },
]

export function AppLayout() {
  const { profile, organization, signOut } = useAuth()
  const { theme, toggle } = useTheme()
  const [open, setOpen] = useState(false)
  const location = useLocation()

  return (
    <div className="flex h-full">
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r bg-card transition-transform lg:static lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center gap-3 border-b px-5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Wifi className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold leading-tight">NetPlant</p>
            <p className="truncate text-xs text-muted-foreground">{organization?.name ?? '—'}</p>
          </div>
          <button className="ml-auto lg:hidden" onClick={() => setOpen(false)} aria-label="Tutup menu">
            <X className="size-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                  isActive ? 'bg-accent font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )
              }
            >
              <n.icon className="size-4" />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t p-3">
          <div className="mb-2 px-2">
            <p className="truncate text-sm font-medium">{profile?.full_name || profile?.email}</p>
            <p className="text-xs text-muted-foreground">{profile ? ROLE_LABEL[profile.role] : ''}</p>
          </div>
          <div className="flex gap-1">
            <button onClick={toggle} className="flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-muted" title="Ganti tema">
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
              {theme === 'dark' ? 'Terang' : 'Gelap'}
            </button>
            <button onClick={signOut} className="flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive hover:bg-muted">
              <LogOut className="size-4" /> Keluar
            </button>
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-3 border-b bg-card px-4 lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Buka menu">
            <Menu className="size-5" />
          </button>
          <span className="font-semibold">NetPlant</span>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto">
          <ErrorBoundary inline key={location.pathname}>
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}

export function PageContainer({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-7xl p-4 sm:p-6', className)}>{children}</div>
}
