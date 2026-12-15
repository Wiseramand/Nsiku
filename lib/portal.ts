import 'server-only'

import { and, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  lawFirmCaseMembers,
  lawFirmCases,
  lawFirmMemberships,
  lawFirmRolePermissions,
  lawFirmRoles,
} from '@/lib/db/schema'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

const DEFAULT_CLIENT_MANAGER_ROLES = ['firm_admin', 'managing_partner', 'administrative']

/**
 * Destinatários internos de uma comunicação de um cliente: advogados
 * responsáveis e colaboradores dos processos do cliente, mais os membros com
 * permissão de gestão de clientes (explícita ou do papel padrão). O próprio
 * cliente não é membro da firma, pelo que nunca aparece nesta lista.
 */
export async function getFirmClientRecipients(tx: Tx, tenantId: string, clientId: string): Promise<string[]> {
  const cases = await tx
    .select({ id: lawFirmCases.id, assignedLawyerId: lawFirmCases.assignedLawyerId })
    .from(lawFirmCases)
    .where(and(eq(lawFirmCases.tenantId, tenantId), eq(lawFirmCases.clientId, clientId)))
  const caseIds = cases.map((c) => c.id)
  const members = caseIds.length
    ? await tx.select({ userId: lawFirmCaseMembers.userId }).from(lawFirmCaseMembers).where(and(eq(lawFirmCaseMembers.tenantId, tenantId), inArray(lawFirmCaseMembers.caseId, caseIds)))
    : []
  const managers = await tx
    .select({ userId: lawFirmMemberships.userId })
    .from(lawFirmMemberships)
    .innerJoin(lawFirmRoles, and(eq(lawFirmRoles.tenantId, tenantId), eq(lawFirmRoles.code, lawFirmMemberships.role)))
    .innerJoin(lawFirmRolePermissions, and(
      eq(lawFirmRolePermissions.tenantId, tenantId),
      eq(lawFirmRolePermissions.roleId, lawFirmRoles.id),
      eq(lawFirmRolePermissions.permissionKey, 'clients.manage'),
      eq(lawFirmRolePermissions.granted, true),
    ))
    .where(eq(lawFirmMemberships.tenantId, tenantId))
  const allMembers = await tx.select({ userId: lawFirmMemberships.userId, role: lawFirmMemberships.role }).from(lawFirmMemberships).where(eq(lawFirmMemberships.tenantId, tenantId))
  const fallbackManagers = allMembers.filter((m) => DEFAULT_CLIENT_MANAGER_ROLES.includes(m.role)).map((m) => m.userId)

  return [...new Set([
    ...cases.map((c) => c.assignedLawyerId).filter((id): id is string => Boolean(id)),
    ...members.map((m) => m.userId),
    ...managers.map((m) => m.userId),
    ...fallbackManagers,
  ])]
}