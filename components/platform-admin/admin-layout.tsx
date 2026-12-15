'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard,
  Building2,
  Package,
  Tag,
  CreditCard,
  HeadphonesIcon,
  ChevronRight,
  Menu,
  X,
  LogOut,
  Shield,
} from 'lucide-react'
import { useState } from 'react'
import { signOut } from '@/lib/auth-client'
import { BrandMark } from '@/components/brand-mark'

type AdminLayoutProps = {
  children: React.ReactNode
  admin: { name: string; email?: string }
}

const navigation = [
  { name: 'Dashboard',   href: '/platform-admin',            icon: LayoutDashboard },
  { name: 'Escritórios', href: '/platform-admin/firms',      icon: Building2 },
  { name: 'Planos',      href: '/platform-admin/plans',      icon: Package },
  { name: 'Promoções',   href: '/platform-admin/promotions', icon: Tag },
  { name: 'Pagamentos',  href: '/platform-admin/payments',   icon: CreditCard },
  { name: 'Suporte',     href: '/platform-admin/support',    icon: HeadphonesIcon },
]

export function AdminLayout({ children, admin }: AdminLayoutProps) {
  const pathname = usePathname()
  const router = useRouter()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  const initials = admin.name
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase()

  const activeNav = navigation.find(
    (n) => pathname === n.href || (n.href !== '/platform-admin' && pathname.startsWith(n.href + '/'))
  )

  async function handleSignOut() {
    setSigningOut(true)
    await signOut()
    router.push('/sign-in-admin')
    router.refresh()
  }

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--nsiku-ivory)', color: 'var(--nsiku-ink)' }}>
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          style={{ background: 'rgba(23,23,19,0.6)' }}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar — mesma paleta que workspace-sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[246px] flex-col transition-transform duration-300 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ background: 'var(--nsiku-ink)', color: '#f1eee7' }}
      >
        {/* Logo */}
        <div className="flex h-[70px] shrink-0 items-center justify-between px-5" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <Link href="/platform-admin" className="flex items-center gap-3">
            <BrandMark compact />
          </Link>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden p-1" style={{ color: '#918e86' }}>
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Admin badge */}
        <div className="mx-4 mt-5 mb-4 flex items-center gap-2 rounded px-3 py-2" style={{ background: 'rgba(200,169,106,0.08)', border: '1px solid rgba(200,169,106,0.18)' }}>
          <Shield className="h-3.5 w-3.5 shrink-0" style={{ color: '#c8a96a' }} />
          <span className="text-xs font-semibold tracking-widest uppercase" style={{ color: '#c8a96a', fontSize: 9, letterSpacing: '0.16em' }}>
            Administração da Plataforma
          </span>
        </div>

        {/* Navigation */}
        <nav className="flex flex-col gap-1 flex-1 overflow-y-auto px-3 pb-4">
          {navigation.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/platform-admin' && pathname.startsWith(item.href + '/'))
            return (
              <Link
                key={item.name}
                href={item.href}
                className="flex items-center gap-3 rounded px-3 py-2.5 text-xs font-medium transition-colors no-underline"
                style={
                  isActive
                    ? { borderLeft: '2px solid #c8a96a', background: 'rgba(200,169,106,0.1)', color: '#e6d5af' }
                    : { color: '#aaa69d', borderLeft: '2px solid transparent' }
                }
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{item.name}</span>
                {isActive && <ChevronRight className="h-3 w-3" style={{ color: '#c8a96a' }} />}
              </Link>
            )
          })}
        </nav>

        {/* Footer — igual ao workspace-sidebar */}
        <div className="shrink-0 px-4 pb-4" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="flex items-center gap-3 pt-4 pb-2">
            <div
              className="flex h-[29px] w-[29px] shrink-0 items-center justify-center rounded"
              style={{ border: '1px solid rgba(255,255,255,0.16)', color: '#dedbd3', fontFamily: 'Arial, sans-serif', fontSize: 11 }}
            >
              {initials}
            </div>
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <strong className="block truncate text-xs font-semibold" style={{ color: '#dedbd3', fontSize: 10 }}>{admin.name}</strong>
              <small className="block truncate" style={{ color: '#918e86', fontSize: 8 }}>{admin.email ?? 'Administrador'}</small>
            </div>
          </div>
          <button
            onClick={handleSignOut}
            disabled={signingOut}
            className="mt-2 flex items-center justify-center gap-2 rounded px-3 py-2 text-xs transition-colors no-underline w-full"
            style={{ color: '#96928a', border: '1px solid rgba(255,255,255,0.08)', background: 'transparent', cursor: signingOut ? 'not-allowed' : 'pointer', opacity: signingOut ? 0.6 : 1 }}
          >
            <LogOut className="h-3.5 w-3.5" />
            {signingOut ? 'A terminar...' : 'Terminar sessão'}
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <header
          className="flex h-14 shrink-0 items-center justify-between px-6"
          style={{ background: 'rgba(255,254,250,0.9)', borderBottom: '1px solid #e9e5dc', backdropFilter: 'blur(8px)' }}
        >
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-1" style={{ color: '#8a867c' }}>
            <Menu className="h-5 w-5" />
          </button>

          {/* Breadcrumb — mesmo estilo workspace-topbar */}
          <div className="hidden lg:flex items-center gap-2" style={{ color: '#8a867c', fontSize: 8, fontWeight: 600, letterSpacing: '0.14em' }}>
            <span style={{ color: '#987944' }}>NSIKU ADMIN</span>
            <ChevronRight className="h-3 w-3" />
            <span>{activeNav?.name.toUpperCase() ?? 'DASHBOARD'}</span>
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <span className="hidden sm:flex items-center gap-1.5" style={{ color: '#878d7d', fontSize: 8, letterSpacing: '0.1em', fontWeight: 600 }}>
              <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: '#9ab084' }} />
              PLATAFORMA ACTIVA
            </span>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto" style={{ background: 'var(--nsiku-ivory)' }}>
          {children}
        </main>
      </div>
    </div>
  )
}
