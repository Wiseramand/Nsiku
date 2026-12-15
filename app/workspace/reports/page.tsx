import { and, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { BarChart3, BriefcaseBusiness, Clock, Coins, UsersRound } from 'lucide-react'
import { ManagementHeading } from '@/components/workspace/management-panels'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import {
  lawFirmCases,
  lawFirmClients,
  lawFirmCorrespondence,
  lawFirmFinancialRecords,
  lawFirmMemberships,
  lawFirmRoles,
  lawFirmTimeEntries,
  user as userTable,
} from '@/lib/db/schema'
import { defaultRoles } from '@/lib/permissions'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Relatórios e Produtividade | NSIKU' }

const currency = (value: number) =>
  new Intl.NumberFormat('pt-AO', { style: 'currency', currency: 'AOA', maximumFractionDigits: 0 }).format(value)

export default async function ReportsPage() {
  const context = await requireWorkspacePermission('dashboard.read')
  const tenantId = context.workspace.tenantId

  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`)

    const [clients, cases, finances, timeEntries, members, correspondence] = await Promise.all([
      tx.select({ status: lawFirmClients.status }).from(lawFirmClients).where(eq(lawFirmClients.tenantId, tenantId)),
      tx.select({ status: lawFirmCases.status, areaOfLaw: lawFirmCases.areaOfLaw, assignedLawyerId: lawFirmCases.assignedLawyerId }).from(lawFirmCases).where(eq(lawFirmCases.tenantId, tenantId)),
      tx.select({ recordType: lawFirmFinancialRecords.recordType, amount: lawFirmFinancialRecords.amount, status: lawFirmFinancialRecords.status }).from(lawFirmFinancialRecords).where(eq(lawFirmFinancialRecords.tenantId, tenantId)),
      tx.select({ userId: lawFirmTimeEntries.userId, durationMinutes: lawFirmTimeEntries.durationMinutes, hourlyRate: lawFirmTimeEntries.hourlyRate, status: lawFirmTimeEntries.status, billable: lawFirmTimeEntries.billable }).from(lawFirmTimeEntries).where(eq(lawFirmTimeEntries.tenantId, tenantId)),
      tx.select({ userId: lawFirmMemberships.userId, name: userTable.name, role: lawFirmMemberships.role, roleName: lawFirmRoles.name }).from(lawFirmMemberships).innerJoin(userTable, eq(userTable.id, lawFirmMemberships.userId)).leftJoin(lawFirmRoles, and(eq(lawFirmRoles.code, lawFirmMemberships.role), eq(lawFirmRoles.tenantId, tenantId))).where(eq(lawFirmMemberships.tenantId, tenantId)),
      tx.select({ direction: lawFirmCorrespondence.direction, status: lawFirmCorrespondence.status }).from(lawFirmCorrespondence).where(eq(lawFirmCorrespondence.tenantId, tenantId)),
    ])

    const activeClients = clients.filter((c) => c.status === 'active').length
    const suspendedClients = clients.filter((c) => c.status === 'suspended').length
    const inactiveClients = clients.filter((c) => c.status === 'inactive').length

    const openCases = cases.filter((c) => c.status === 'open').length
    const onHoldCases = cases.filter((c) => c.status === 'on_hold').length
    const closedCases = cases.filter((c) => c.status === 'closed').length

    const casesByAreaMap = new Map<string, number>()
    for (const c of cases) {
      casesByAreaMap.set(c.areaOfLaw, (casesByAreaMap.get(c.areaOfLaw) ?? 0) + 1)
    }
    const casesByArea = Array.from(casesByAreaMap.entries()).sort((a, b) => b[1] - a[1])

    const totalInvoiced = finances.filter((f) => f.recordType === 'invoice' && f.status !== 'cancelled').reduce((s, f) => s + Number(f.amount), 0)
    const totalPayments = finances.filter((f) => f.recordType === 'payment' && f.status !== 'cancelled').reduce((s, f) => s + Number(f.amount), 0)
    const totalExpenses = finances.filter((f) => f.recordType === 'expense' && f.status !== 'cancelled').reduce((s, f) => s + Number(f.amount), 0)
    const collectionRate = totalInvoiced > 0 ? Math.min(100, Math.round((totalPayments / totalInvoiced) * 100)) : 0

    const totalMinutes = timeEntries.reduce((s, t) => s + t.durationMinutes, 0)
    const unbilledValue = timeEntries.filter((t) => t.status === 'unbilled' && t.billable).reduce((s, t) => s + (t.durationMinutes / 60) * Number(t.hourlyRate), 0)

    const workload = members.map((m) => {
      const memberCases = cases.filter((c) => c.assignedLawyerId === m.userId && c.status === 'open').length
      const memberMinutes = timeEntries.filter((t) => t.userId === m.userId).reduce((s, t) => s + t.durationMinutes, 0)
      return { ...m, memberCases, memberMinutes }
    }).sort((a, b) => b.memberCases - a.memberCases || b.memberMinutes - a.memberMinutes)

    return {
      totalClients: clients.length,
      activeClients,
      suspendedClients,
      inactiveClients,
      totalCases: cases.length,
      openCases,
      onHoldCases,
      closedCases,
      casesByArea,
      totalInvoiced,
      totalPayments,
      totalExpenses,
      collectionRate,
      totalMinutes,
      unbilledValue,
      workload,
      correspondenceTotal: correspondence.length,
      correspondencePending: correspondence.filter((c) => c.status === 'pending_reply').length,
    }
  })

  if (!context.workspace.firm) notFound()
  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
      <div className="legal-page">
        <ManagementHeading
          eyebrow="RELATÓRIOS EXECUTIVOS"
          title="Produtividade, carteira e desempenho."
          description="Visão consolidada da carteira de clientes, processos por área, horas trabalhadas e taxa de cobrança do escritório."
          icon="building"
        />

        <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', marginBottom: '1.5rem' }}>
          <article className="management-card">
            <span className="management-card-kicker"><UsersRound size={13} style={{ display: 'inline', marginRight: '0.3rem' }} />CLIENTES</span>
            <h2 style={{ fontSize: '1.75rem', margin: '0.25rem 0' }}>{data.totalClients}</h2>
            <p className="management-intro" style={{ marginBottom: 0 }}>{data.activeClients} ativos · {data.suspendedClients} suspensos · {data.inactiveClients} inativos</p>
          </article>
          <article className="management-card">
            <span className="management-card-kicker"><BriefcaseBusiness size={13} style={{ display: 'inline', marginRight: '0.3rem' }} />PROCESSOS</span>
            <h2 style={{ fontSize: '1.75rem', margin: '0.25rem 0' }}>{data.totalCases}</h2>
            <p className="management-intro" style={{ marginBottom: 0 }}>{data.openCases} em curso · {data.onHoldCases} suspensos · {data.closedCases} encerrados</p>
          </article>
          <article className="management-card">
            <span className="management-card-kicker"><Coins size={13} style={{ display: 'inline', marginRight: '0.3rem' }} />TAXA DE COBRANÇA</span>
            <h2 style={{ fontSize: '1.75rem', margin: '0.25rem 0' }}>{data.collectionRate}%</h2>
            <p className="management-intro" style={{ marginBottom: 0 }}>Recebido: {currency(data.totalPayments)} de {currency(data.totalInvoiced)}</p>
          </article>
          <article className="management-card">
            <span className="management-card-kicker"><Clock size={13} style={{ display: 'inline', marginRight: '0.3rem' }} />TIMESHEET</span>
            <h2 style={{ fontSize: '1.75rem', margin: '0.25rem 0' }}>{Math.floor(data.totalMinutes / 60)}h {String(data.totalMinutes % 60).padStart(2, '0')}m</h2>
            <p className="management-intro" style={{ marginBottom: 0 }}>Por faturar: {currency(data.unbilledValue)} · Protocolos pendentes: {data.correspondencePending}</p>
          </article>
        </div>

        <div className="management-grid management-grid--two legal-grid">
          <section className="management-card" aria-labelledby="reports-areas-heading">
            <div className="management-card-heading">
              <div>
                <span className="management-card-kicker">DISTRIBUIÇÃO JURÍDICA</span>
                <h2 id="reports-areas-heading">Processos por área de direito</h2>
              </div>
              <span className="legal-heading-icon"><BarChart3 aria-hidden="true" /></span>
            </div>
            <div className="management-record-list">
              {data.casesByArea.length === 0 ? (
                <p className="management-empty">Sem processos registados.</p>
              ) : (
                data.casesByArea.map(([area, count]) => (
                  <div key={area} className="management-record" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{area}</strong>
                    <span className="management-status">{count} {count === 1 ? 'processo' : 'processos'}</span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="management-card" aria-labelledby="reports-team-heading">
            <div className="management-card-heading">
              <div>
                <span className="management-card-kicker">CARGA DA EQUIPA</span>
                <h2 id="reports-team-heading">Processos ativos e horas por membro</h2>
              </div>
              <span className="legal-heading-icon"><UsersRound aria-hidden="true" /></span>
            </div>
            <div className="management-record-list">
              {data.workload.length === 0 ? (
                <p className="management-empty">Sem membros registados.</p>
              ) : (
                data.workload.map((member) => (
                  <div key={member.userId} className="management-record" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <div>
                      <strong>{member.name}</strong>
                      <small style={{ display: 'block', color: 'var(--text-muted, #64748b)' }}>{member.roleName ?? defaultRoles.find((r) => r.code === member.role)?.name ?? member.role}</small>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <span className="management-status">{member.memberCases} {member.memberCases === 1 ? 'ativo' : 'ativos'}</span>
                      <span className="management-status">{Math.floor(member.memberMinutes / 60)}h {String(member.memberMinutes % 60).padStart(2, '0')}m</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </WorkspaceShell>
  )
}
