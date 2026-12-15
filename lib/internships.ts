import 'server-only'

import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  lawFirmAuditLogs,
  lawFirmMemberProfiles,
  lawFirmMemberships,
  lawFirmNotifications,
} from '@/lib/db/schema'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export function internshipTransitionDate(startedAt: string | null | undefined, durationMonths: number): Date | null {
  if (!startedAt) return null
  const start = new Date(`${startedAt}T00:00:00`)
  if (Number.isNaN(start.getTime())) return null
  const end = new Date(start)
  end.setMonth(end.getMonth() + durationMonths)
  return end
}

export function isPromotionEligible(
  role: string,
  evaluationStatus: string,
  startedAt: string | null | undefined,
  durationMonths: number,
  now = new Date(),
): boolean {
  if (role !== 'trainee_lawyer' || evaluationStatus !== 'approved') return false
  const transition = internshipTransitionDate(startedAt, durationMonths)
  return Boolean(transition && now.getTime() >= transition.getTime())
}

/**
 * Promove automaticamente o estagiário a advogado associado quando o prazo do
 * estágio terminou e a avaliação do patrono é "apto". Corre dentro de uma
 * transacção com app.tenant_id definido. Devolve true se promoveu.
 */
export async function maybePromoteIntern(
  tx: Transaction,
  tenantId: string,
  userId: string,
  actorUserId: string,
): Promise<boolean> {
  const [membership] = await tx
    .select({ role: lawFirmMemberships.role })
    .from(lawFirmMemberships)
    .where(and(eq(lawFirmMemberships.tenantId, tenantId), eq(lawFirmMemberships.userId, userId)))
    .limit(1)
  if (!membership || membership.role !== 'trainee_lawyer') return false

  const [profile] = await tx
    .select({
      internshipStartedAt: lawFirmMemberProfiles.internshipStartedAt,
      internshipDurationMonths: lawFirmMemberProfiles.internshipDurationMonths,
      internshipEvaluationStatus: lawFirmMemberProfiles.internshipEvaluationStatus,
      patronoUserId: lawFirmMemberProfiles.patronoUserId,
    })
    .from(lawFirmMemberProfiles)
    .where(and(eq(lawFirmMemberProfiles.tenantId, tenantId), eq(lawFirmMemberProfiles.userId, userId)))
    .limit(1)
  if (!profile) return false
  if (!isPromotionEligible(membership.role, profile.internshipEvaluationStatus, profile.internshipStartedAt, profile.internshipDurationMonths)) return false

  await tx
    .update(lawFirmMemberships)
    .set({ role: 'associate_lawyer' })
    .where(and(eq(lawFirmMemberships.tenantId, tenantId), eq(lawFirmMemberships.userId, userId)))

  await tx.insert(lawFirmAuditLogs).values({
    tenantId,
    actorUserId,
    action: 'member.internship.promoted',
    entityType: 'member',
    entityId: null,
    details: { userId, fromRole: 'trainee_lawyer', toRole: 'associate_lawyer' },
  })

  const recipients = new Set<string>([userId])
  if (profile.patronoUserId) recipients.add(profile.patronoUserId)
  const admins = await tx
    .select({ userId: lawFirmMemberships.userId })
    .from(lawFirmMemberships)
    .where(and(eq(lawFirmMemberships.tenantId, tenantId), eq(lawFirmMemberships.role, 'firm_admin')))
  for (const admin of admins) recipients.add(admin.userId)

  await tx.insert(lawFirmNotifications).values(
    [...recipients].map((recipient) => ({
      tenantId,
      userId: recipient,
      notificationType: 'internship.promoted',
      title: 'Estágio concluído — promoção a Advogado',
      body: 'O prazo do estágio terminou e a avaliação foi aprovada. O membro passou a Advogado associado.',
    })),
  )
  return true
}