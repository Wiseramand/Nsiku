'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, count, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  lawFirmAuditLogs,
  lawFirmCases,
  lawFirmClients,
  lawFirmFinancialRecords,
  lawFirmTimeEntries,
} from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function field(formData: FormData, key: string, max = 300) {
  return String(formData.get(key) ?? '').trim().slice(0, max)
}

export async function createTimeEntry(formData: FormData) {
  const context = await requireWorkspacePermission('cases.read')
  const description = field(formData, 'description', 500)
  const workDate = field(formData, 'workDate', 10)
  const durationMinutes = Number.parseInt(field(formData, 'durationMinutes', 6), 10)
  const hourlyRate = Number.parseFloat(field(formData, 'hourlyRate', 20) || '0')
  const billable = formData.get('billable') === 'on'
  const clientId = field(formData, 'clientId', 36)
  const caseId = field(formData, 'caseId', 36)

  if (
    description.length < 3 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(workDate) ||
    !Number.isFinite(durationMinutes) ||
    durationMinutes < 1 ||
    durationMinutes > 1440 ||
    !Number.isFinite(hourlyRate) ||
    hourlyRate < 0 ||
    (clientId && !uuidPattern.test(clientId)) ||
    (caseId && !uuidPattern.test(caseId))
  ) {
    redirect('/workspace/timesheet?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)

      let resolvedClientId = clientId || null
      if (caseId) {
        const [c] = await tx.select({ id: lawFirmCases.id, clientId: lawFirmCases.clientId })
          .from(lawFirmCases)
          .where(and(eq(lawFirmCases.id, caseId), eq(lawFirmCases.tenantId, tenantId)))
          .limit(1)
        if (!c) throw new Error('invalid-case')
        if (!resolvedClientId) resolvedClientId = c.clientId
      }
      if (resolvedClientId) {
        const [cl] = await tx.select({ id: lawFirmClients.id })
          .from(lawFirmClients)
          .where(and(eq(lawFirmClients.id, resolvedClientId), eq(lawFirmClients.tenantId, tenantId)))
          .limit(1)
        if (!cl) throw new Error('invalid-client')
      }

      const [entry] = await tx.insert(lawFirmTimeEntries).values({
        tenantId,
        userId: context.session.user.id,
        clientId: resolvedClientId,
        caseId: caseId || null,
        description,
        workDate,
        durationMinutes,
        hourlyRate,
        billable,
        status: billable ? 'unbilled' : 'non_billable',
      }).returning({ id: lawFirmTimeEntries.id })

      await tx.insert(lawFirmAuditLogs).values({
        tenantId,
        actorUserId: context.session.user.id,
        action: 'timesheet.created',
        entityType: 'time_entry',
        entityId: entry.id,
        details: { durationMinutes, billable },
      })
    })
  } catch {
    redirect('/workspace/timesheet?result=error')
  }

  revalidatePath('/workspace/timesheet')
  revalidatePath('/workspace/reports')
  redirect('/workspace/timesheet?result=created')
}

export async function billTimeEntry(formData: FormData) {
  const context = await requireWorkspacePermission('finance.manage')
  const entryId = field(formData, 'entryId', 36)
  if (!uuidPattern.test(entryId)) redirect('/workspace/timesheet?result=invalid')

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)

      const [entry] = await tx.select().from(lawFirmTimeEntries)
        .where(and(eq(lawFirmTimeEntries.id, entryId), eq(lawFirmTimeEntries.tenantId, tenantId)))
        .limit(1)
        .for('update')

      if (!entry || entry.status !== 'unbilled' || !entry.billable) {
        throw new Error('not-billable')
      }

      const amount = Math.max(1, Number(((entry.durationMinutes / 60) * Number(entry.hourlyRate)).toFixed(2)))
      const [{ totalInv }] = await tx.select({ totalInv: count() })
        .from(lawFirmFinancialRecords)
        .where(eq(lawFirmFinancialRecords.tenantId, tenantId))
      const ref = `FAT-TS-${new Date().getFullYear()}-${String(Number(totalInv) + 1).padStart(4, '0')}`

      const [invoice] = await tx.insert(lawFirmFinancialRecords).values({
        tenantId,
        recordType: 'invoice',
        reference: ref,
        description: `Honorários (Timesheet): ${entry.description}`,
        category: 'honorarios',
        amount,
        currency: 'AOA',
        status: 'issued',
        clientId: entry.clientId,
        caseId: entry.caseId,
        issuedAt: new Date().toISOString().slice(0, 10),
        notes: `Gerada automaticamente a partir de ${entry.durationMinutes} min registados em ${entry.workDate}.`,
        createdBy: context.session.user.id,
      }).returning({ id: lawFirmFinancialRecords.id })

      await tx.update(lawFirmTimeEntries).set({
        status: 'billed',
        invoiceId: invoice.id,
        updatedAt: new Date(),
      }).where(and(eq(lawFirmTimeEntries.id, entry.id), eq(lawFirmTimeEntries.tenantId, tenantId)))

      await tx.insert(lawFirmAuditLogs).values({
        tenantId,
        actorUserId: context.session.user.id,
        action: 'timesheet.billed',
        entityType: 'time_entry',
        entityId: entry.id,
        details: { invoiceId: invoice.id, reference: ref, amount },
      })
    })
  } catch {
    redirect('/workspace/timesheet?result=bill-error')
  }

  revalidatePath('/workspace/timesheet')
  revalidatePath('/workspace/finance')
  revalidatePath('/workspace/reports')
  redirect('/workspace/timesheet?result=billed')
}

export async function deleteTimeEntry(formData: FormData) {
  const context = await requireWorkspacePermission('cases.read')
  const entryId = field(formData, 'entryId', 36)
  if (!uuidPattern.test(entryId)) redirect('/workspace/timesheet?result=invalid')

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      await setTenantContext(tx, context.session.user.id, tenantId)
      const [entry] = await tx.select({ id: lawFirmTimeEntries.id, userId: lawFirmTimeEntries.userId, status: lawFirmTimeEntries.status })
        .from(lawFirmTimeEntries)
        .where(and(eq(lawFirmTimeEntries.id, entryId), eq(lawFirmTimeEntries.tenantId, tenantId)))
        .limit(1)
      if (!entry || entry.status === 'billed') throw new Error('cannot-delete')
      if (entry.userId !== context.session.user.id && !context.permissions.includes('finance.manage')) {
        throw new Error('forbidden')
      }
      await tx.delete(lawFirmTimeEntries).where(and(eq(lawFirmTimeEntries.id, entryId), eq(lawFirmTimeEntries.tenantId, tenantId)))
    })
  } catch {
    redirect('/workspace/timesheet?result=error')
  }

  revalidatePath('/workspace/timesheet')
  revalidatePath('/workspace/reports')
  redirect('/workspace/timesheet?result=deleted')
}
