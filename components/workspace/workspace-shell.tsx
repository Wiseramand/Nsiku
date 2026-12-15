'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Banknote, BarChart3, BookOpen, Building2, BriefcaseBusiness, CalendarDays, ChevronDown, ClipboardList, Clock, FileArchive, FileText, GitBranch, GraduationCap, LayoutDashboard, LogOut, MailCheck, Menu, Settings, ShieldCheck, UsersRound, X, MessageCircle, Sparkles, LifeBuoy, ListChecks } from 'lucide-react'
import { signOut } from '@/lib/auth-client'
import { NotificationBell } from '@/components/workspace/notification-bell'
import { BrandMark } from '@/components/brand-mark'
import { useWorkspaceBilling } from '@/components/workspace/workspace-billing'

type WorkspaceShellProps = {
  user: { id: string; name: string; email: string }
  firm: { name: string; slug: string; status: string; role: string; id: string }
  permissions?: string[]
  children: React.ReactNode
}

export function WorkspaceShell({ user, firm, permissions = [], children }: WorkspaceShellProps) {
  const router = useRouter()
  const pathname = usePathname()
  const billing = useWorkspaceBilling()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const navigationGroups: { caption: string; items: { href: string; label: string; permission: string; icon: typeof LayoutDashboard; module?: string }[] }[] = [
    { caption: 'O MEU ESPAÇO', items: [
      { href: '/workspace', label: 'Visão geral', permission: 'dashboard.read', icon: LayoutDashboard },
      { href: '/workspace/my-interns', label: 'Os meus estagiários', permission: 'interns.mentor', icon: GraduationCap },
      { href: '/workspace/tasks', label: 'Tarefas', permission: 'tasks.read', icon: ClipboardList },
      { href: '/workspace/calendar', label: 'Agenda jurídica', permission: 'calendar.read', icon: CalendarDays },
      { href: '/workspace/chat', label: 'Chat interno', permission: 'chat.read', icon: MessageCircle },
    ] },
    { caption: 'CLIENTES E PROCESSOS', items: [
      { href: '/workspace/clients', label: 'Clientes', permission: 'clients.read', icon: UsersRound },
      { href: '/workspace/cases', label: 'Processos', permission: 'cases.read', icon: FileText },
      { href: '/workspace/timesheet', label: 'Timesheet', permission: 'cases.read', icon: Clock },
      { href: '/workspace/portal', label: 'Portal do cliente', permission: 'clients.manage', icon: MessageCircle, module: 'portal' },
    ] },
    { caption: 'DOCUMENTOS', items: [
      { href: '/workspace/documents', label: 'Documentos', permission: 'documents.read', icon: FileText },
      { href: '/workspace/archives', label: 'Arquivos', permission: 'documents.read', icon: FileArchive },
      { href: '/workspace/correspondence', label: 'Protocolo', permission: 'documents.read', icon: MailCheck },
      { href: '/workspace/legislation', label: 'Legislação', permission: 'documents.read', icon: BookOpen },
      { href: '/workspace/intelligence', label: 'NSIKU Intelligence', permission: 'documents.read', icon: Sparkles, module: 'intelligence' },
    ] },
    { caption: 'EQUIPA E ESTRUTURA', items: [
      { href: '/workspace/members', label: 'Equipa', permission: 'members.read', icon: UsersRound },
      { href: '/workspace/departments', label: 'Departamentos e cargos', permission: 'departments.read', icon: Building2 },
      { href: '/workspace/roles', label: 'Papéis profissionais', permission: 'roles.read', icon: BriefcaseBusiness },
      { href: '/workspace/permissions', label: 'Permissões', permission: 'permissions.read', icon: ShieldCheck },
      { href: '/workspace/tasks/workflows', label: 'Fluxos de aprovação', permission: 'approvals.read', icon: GitBranch },
    ] },
    { caption: 'GESTÃO', items: [
      { href: '/workspace/finance', label: 'Financeiro', permission: 'finance.read', icon: Banknote, module: 'finance' },
      { href: '/workspace/reports', label: 'Relatórios', permission: 'dashboard.read', icon: BarChart3 },
      { href: '/workspace/firm-profile', label: 'Perfil da empresa', permission: 'organization.read', icon: Settings },
    ] },
    { caption: 'AJUDA', items: [
      { href: '/workspace/onboarding', label: 'Primeiros passos', permission: 'dashboard.read', icon: ListChecks },
      { href: '/workspace/security', label: 'Segurança da conta', permission: 'dashboard.read', icon: ShieldCheck },
      { href: '/workspace/support', label: 'Ajuda e suporte', permission: 'dashboard.read', icon: LifeBuoy },
    ] },
  ]
  const missingModules = billing.modules ? ['finance', 'portal', 'intelligence'].filter((module) => !billing.modules!.includes(module)) : []
  if (billing.isFirmAdmin && missingModules.length > 0) {
    navigationGroups.find(({ caption }) => caption === 'GESTÃO')?.items.push({ href: '/workspace/upgrade', label: 'Melhorar plano', permission: 'dashboard.read', icon: Sparkles })
  }
  const visibleGroups = navigationGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => permissions.includes(item.permission) && (!item.module || !billing.modules || billing.modules.includes(item.module))) }))
    .filter((group) => group.items.length > 0)

  async function handleSignOut() {
    setSigningOut(true)
    await signOut()
    router.push('/sign-in')
    router.refresh()
  }

  return (
    <div className="workspace-layout" onKeyDown={(event) => { if (event.key === 'Escape' && mobileOpen) setMobileOpen(false) }}>
      <button className="mobile-menu-button" type="button" onClick={() => setMobileOpen(true)} aria-label="Abrir navegação" aria-expanded={mobileOpen} aria-controls="workspace-navigation-panel"><Menu size={20} /></button>
      {mobileOpen && <button className="mobile-scrim" type="button" onClick={() => setMobileOpen(false)} aria-label="Fechar navegação" />}
      <aside id="workspace-navigation-panel" className={`workspace-sidebar${mobileOpen ? ' workspace-sidebar--open' : ''}`}>
        <div className="sidebar-brand"><BrandMark compact /><button className="mobile-close" type="button" onClick={() => setMobileOpen(false)} aria-label="Fechar menu"><X size={18} /></button></div>
        <div className="firm-switcher"><span className="firm-avatar">{firm.name.slice(0, 1).toUpperCase()}</span><span className="firm-switcher-copy"><strong>{firm.name}</strong><small>ESCRITÓRIO JURÍDICO</small></span><ChevronDown size={15} aria-hidden="true" /></div>
        <nav className="workspace-nav" aria-label="Navegação principal">
          {visibleGroups.map((group) => (
            <div className="nav-group" key={group.caption}>
              <span className="nav-group-caption">{group.caption}</span>
              {group.items.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || (href !== '/workspace' && pathname.startsWith(`${href}/`))
                return <a key={href} className={`nav-link${active ? ' nav-link--active' : ''}`} href={href} aria-current={active ? 'page' : undefined} onClick={() => setMobileOpen(false)}><Icon size={17} /><span>{label}</span></a>
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom"><div className="sidebar-security"><ShieldCheck size={17} /><span><strong>Espaço protegido</strong><small>Isolamento ativo</small></span></div><div className="user-summary"><span className="user-avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="user-summary-copy"><strong>{user.name}</strong><small>{user.email}</small></span><button className="signout-button" type="button" onClick={handleSignOut} disabled={signingOut} aria-label="Terminar sessão" title="Terminar sessão"><LogOut size={16} /></button></div></div>
      </aside>
      <main className="workspace-main"><header className="workspace-topbar"><span>ESPAÇO <span className="gold-dot">/</span> {firm.name.toUpperCase()}</span><div style={{ display: 'flex', alignItems: 'center', gap: 16, marginLeft: 'auto' }}><NotificationBell tenantId={firm.id} userId={user.id} userName={user.name} /><span className="topbar-secure"><ShieldCheck size={15} /> SESSÃO SEGURA</span></div></header>{billing.notice && <div className={`billing-banner billing-banner--${billing.notice.tone}`} role="status"><span>{billing.notice.text}</span>{billing.isFirmAdmin && <Link href={billing.notice.href}>{billing.notice.cta} <span aria-hidden="true">→</span></Link>}</div>}{billing.isFirmAdmin && !billing.twoFactorEnabled && pathname !== '/workspace/security' && <div className="billing-banner billing-banner--warning" role="status"><span>Proteja o escritório: active a verificação de dois factores na sua conta de administrador.</span><Link href="/workspace/security">Activar 2FA <span aria-hidden="true">→</span></Link></div>}<div className="workspace-content">{children}</div></main>
    </div>
  )
}
