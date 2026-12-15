import Link from 'next/link'
import { ArrowRight, Bell, CalendarClock, CheckCircle2, CircleAlert, ClipboardCheck, Gavel, Inbox, Sparkles } from 'lucide-react'
import type { ActionDashboard, DashboardTone } from '@/lib/dashboard'

const toneIcon: Record<DashboardTone, typeof CircleAlert> = {
  urgent: CircleAlert,
  action: ClipboardCheck,
  warn: CalendarClock,
  info: Bell,
  ok: CheckCircle2,
}

export function ActionDashboard({ data, firstName }: { data: ActionDashboard; firstName: string }) {
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Bom dia' : hour < 19 ? 'Boa tarde' : 'Boa noite'

  return (
    <div className="action-dashboard">
      <section className="action-focus">
        <span className="action-focus-kicker"><Sparkles size={15} aria-hidden="true" /> O SEU ESPAÇO</span>
        <h2>{greeting}, {firstName}. Isto precisa de si.</h2>
        <p>{data.focus}</p>
      </section>

      <section className="action-stats" aria-label="Resumo do seu trabalho">
        {data.stats.map((stat) => {
          const Icon = toneIcon[stat.tone]
          return (
            <Link key={stat.label} href={stat.href} className={`action-stat action-stat--${stat.tone}`}>
              <span className="action-stat-icon"><Icon size={18} aria-hidden="true" /></span>
              <span className="action-stat-value">{stat.value}</span>
              <span className="action-stat-label">{stat.label}</span>
              <span className="action-stat-hint">{stat.hint}</span>
            </Link>
          )
        })}
      </section>

      <div className="action-columns">
        <section className="action-feed-card" aria-labelledby="action-feed-heading">
          <div className="action-card-heading">
            <div><span className="management-card-kicker">PRIORIDADES</span><h3 id="action-feed-heading">O que precisa de si hoje</h3></div>
            <span className="action-feed-count">{data.actions.length}</span>
          </div>
          {data.actions.length === 0 ? (
            <div className="action-empty">
              <span><CheckCircle2 size={26} aria-hidden="true" /></span>
              <strong>Está em dia.</strong>
              <p>Sem prazos em atraso, aprovações pendentes ou audiências nos próximos 7 dias. Bom trabalho.</p>
            </div>
          ) : (
            <ol className="action-feed">
              {data.actions.map((action) => {
                const Icon = toneIcon[action.tone]
                return (
                  <li key={action.id}>
                    <Link href={action.href} className={`action-item action-item--${action.tone}`}>
                      <span className="action-item-icon"><Icon size={17} aria-hidden="true" /></span>
                      <span className="action-item-copy">
                        <strong>{action.title}</strong>
                        <small>{action.subtitle}</small>
                      </span>
                      <span className="action-item-when">{action.when}</span>
                      <ArrowRight size={15} aria-hidden="true" className="action-item-arrow" />
                    </Link>
                  </li>
                )
              })}
            </ol>
          )}
        </section>

        <section className="action-side-card" aria-labelledby="action-shortcuts-heading">
          <div className="action-card-heading">
            <div><span className="management-card-kicker">ATALHOS</span><h3 id="action-shortcuts-heading">Ir direto ao trabalho</h3></div>
          </div>
          <div className="action-shortcuts">
            {data.shortcuts.map((shortcut) => (
              <Link key={shortcut.label + shortcut.href} href={shortcut.href} className="action-shortcut">
                <span>{shortcut.label}</span><ArrowRight size={15} aria-hidden="true" />
              </Link>
            ))}
          </div>
          <div className="action-inbox">
            <span className="action-inbox-icon"><Inbox size={18} aria-hidden="true" /></span>
            <div>
              <strong>{data.unreadNotifications > 0 ? `${data.unreadNotifications} ${data.unreadNotifications === 1 ? 'notificação por ler' : 'notificações por ler'}` : 'Caixa de entrada em dia'}</strong>
              <Link href="/workspace/notifications">Ver notificações</Link>
            </div>
          </div>
          <div className="action-secure-note">
            <Gavel size={15} aria-hidden="true" />
            <span>Apenas dados do seu escritório e sob a sua responsabilidade.</span>
          </div>
        </section>
      </div>
    </div>
  )
}