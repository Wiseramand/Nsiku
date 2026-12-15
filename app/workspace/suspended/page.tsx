import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { LeaveSessionButton } from '@/components/auth/leave-session-button'
import { BrandMark } from '@/components/brand-mark'
import { getFirmBilling } from '@/lib/subscription'
import { getWorkspaceContext } from '@/lib/workspace-context'

export const metadata = { title: 'Subscrição suspensa | NSIKU' }

export default async function SuspendedPage() {
  const context = await getWorkspaceContext()
  if (!context.session?.user) redirect('/sign-in')
  if (!context.workspace?.firm) redirect('/workspace')
  const billing = await getFirmBilling(context.workspace.tenantId)
  if (!billing.suspended) redirect('/workspace')

  const isFirmAdmin = context.workspace.roleCode === 'firm_admin'
  const title = billing.state === 'cancelled' ? 'A subscrição foi cancelada.'
    : billing.state === 'expired' ? 'A subscrição expirou.'
    : 'O período de avaliação terminou.'
  const detail = billing.state === 'cancelled'
    ? 'O plano deste escritório foi cancelado pela administração. Contacte a equipa NSIKU para reativar o acesso.'
    : billing.state === 'expired'
    ? `O plano ${billing.plan?.name ?? ''} expirou e o período de tolerância de 7 dias terminou. Renove para restaurar o acesso da equipa.`
    : 'Os 14 dias de avaliação terminaram sem um pagamento confirmado. Escolha um plano e conclua o pagamento para continuar.'

  return (
    <main className="onboarding-page">
      <div className="onboarding-top"><span>NSIKU <span className="gold-dot">/</span> SUBSCRIÇÃO</span><span className="secure-label"><ShieldCheck size={14} /> DADOS PRESERVADOS</span></div>
      <section className="onboarding-card">
        <BrandMark compact />
        <span className="eyebrow" style={{ marginTop: 20 }}>{context.workspace.firm.name.toUpperCase()}</span>
        <h1>{title}</h1>
        <p>{detail}</p>
        <p><strong>Os dados do escritório estão seguros e preservados.</strong> Processos, documentos e registos voltam a ficar acessíveis assim que a subscrição for reativada.</p>
        {isFirmAdmin ? (
          <div className="workspace-shortcuts" style={{ marginTop: 20 }}>
            <Link className="button-primary" href="/workspace/billing">Renovar subscrição <span aria-hidden="true">→</span></Link>
            <Link className="button-secondary" href="/workspace/support">Falar com a NSIKU</Link>
          </div>
        ) : (
          <div className="workspace-shortcuts" style={{ marginTop: 20 }}>
            <Link className="button-secondary" href="/workspace/support">Pedir ajuda</Link>
            <LeaveSessionButton />
          </div>
        )}
        {!isFirmAdmin && <p style={{ marginTop: 16, fontSize: 13 }}>A renovação é feita pelo administrador do escritório ({context.workspace.firm.name}).</p>}
      </section>
    </main>
  )
}