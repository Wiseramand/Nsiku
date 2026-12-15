import { and, asc, eq, sql } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { ManagementHeading } from '@/components/workspace/management-panels'
import { MyInternsList } from '@/components/workspace/my-interns-list'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import { lawFirmMemberProfiles, lawFirmMemberships, user as userTable } from '@/lib/db/schema'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Os meus estagiários | NSIKU' }

const notices: Record<string, string> = {
  'evaluation-saved': 'Avaliação guardada.',
  'intern-promoted': 'Estágio concluído e avaliação aprovada — o estagiário foi promovido a Advogado associado.',
  invalid: 'Verifique os campos e tente novamente.',
  error: 'Não foi possível guardar a avaliação. Nenhuma alteração parcial foi guardada.',
}

export default async function MyInternsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const context = await requireWorkspacePermission('interns.mentor')
  const { result } = await searchParams
  const interns = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${context.session.user.id}, true)`)
    await tx.execute(sql`select set_config('app.tenant_id', ${context.workspace.tenantId}, true)`)
    return tx
      .select({
        userId: lawFirmMemberships.userId,
        name: userTable.name,
        email: userTable.email,
        role: lawFirmMemberships.role,
        barCardNumber: lawFirmMemberProfiles.barCardNumber,
        internshipStartedAt: lawFirmMemberProfiles.internshipStartedAt,
        internshipDurationMonths: lawFirmMemberProfiles.internshipDurationMonths,
        internshipEvaluationStatus: lawFirmMemberProfiles.internshipEvaluationStatus,
        internshipEvaluationNotes: lawFirmMemberProfiles.internshipEvaluationNotes,
      })
      .from(lawFirmMemberProfiles)
      .innerJoin(lawFirmMemberships, and(eq(lawFirmMemberships.tenantId, lawFirmMemberProfiles.tenantId), eq(lawFirmMemberships.userId, lawFirmMemberProfiles.userId)))
      .innerJoin(userTable, eq(userTable.id, lawFirmMemberProfiles.userId))
      .where(and(eq(lawFirmMemberProfiles.tenantId, context.workspace.tenantId), eq(lawFirmMemberProfiles.patronoUserId, context.session.user.id)))
      .orderBy(asc(userTable.name))
  })

  if (!context.workspace.firm) notFound()
  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
      <ManagementHeading eyebrow="ORIENTAÇÃO" title="Os meus estagiários." description="Acompanhe o prazo, a cédula e a avaliação de cada estagiário sob a sua orientação. Ao aprovar no fim do prazo, a promoção a Advogado é automática." icon="users" />
      {result && notices[result] && <p className={`management-result${result === 'error' || result === 'invalid' ? ' management-result--error' : ''}`} role="status">{notices[result]}</p>}
      <section className="management-card">
        <MyInternsList interns={interns.map((intern) => ({
          userId: intern.userId,
          name: intern.name,
          email: intern.email,
          role: intern.role,
          barCardNumber: intern.barCardNumber ?? null,
          internshipStartedAt: intern.internshipStartedAt ?? null,
          internshipDurationMonths: intern.internshipDurationMonths ?? 24,
          internshipEvaluationStatus: intern.internshipEvaluationStatus ?? 'in_progress',
          internshipEvaluationNotes: intern.internshipEvaluationNotes ?? '',
        }))} />
      </section>
    </WorkspaceShell>
  )
}