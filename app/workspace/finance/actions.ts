'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { and, desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  lawFirmAuditLogs,
  lawFirmCases,
  lawFirmClients,
  lawFirmFinancialRecords,
} from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const statuses = ['draft', 'issued', 'paid', 'partial', 'pending', 'cancelled'] as const
const recordTypes = ['invoice', 'expense', 'payment'] as const

function field(data: FormData, key: string, maxLength = 300) {
  return String(data.get(key) ?? '').trim().slice(0, maxLength)
}

async function audit(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], tenantId: string, userId: string, action: string, entityId: string, details: Record<string, unknown>) {
  await tx.insert(lawFirmAuditLogs).values({
    tenantId,
    actorUserId: userId,
    action,
    entityType: 'financial_record',
    entityId,
    details,
  })
}

export async function createFinancialRecord(formData: FormData) {
  const context = await requireWorkspacePermission('finance.manage')
  const recordType = field(formData, 'recordType', 20)
  const description = field(formData, 'description', 180)
  const category = field(formData, 'category', 60) || 'Geral'
  const amountText = field(formData, 'amount', 24)
  const amount = Number(amountText.replace(',', '.'))
  const currency = field(formData, 'currency', 3).toUpperCase() || 'AOA'
  const clientId = field(formData, 'clientId', 36)
  const caseId = field(formData, 'caseId', 36)
  const relatedInvoiceId = field(formData, 'relatedInvoiceId', 36)
  const dueDate = field(formData, 'dueDate', 10)
  const issuedAt = field(formData, 'issuedAt', 10)
  const paymentMethod = field(formData, 'paymentMethod', 60)
  const counterparty = field(formData, 'counterparty', 160)
  const notes = field(formData, 'notes', 1200)
  const validDate = (value: string) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value)

  if (!recordTypes.includes(recordType as (typeof recordTypes)[number]) || description.length < 3 || !Number.isFinite(amount) || amount <= 0 || amount > 9999999999999999 || !/^[A-Z]{3}$/.test(currency) || !validDate(dueDate) || !validDate(issuedAt) || (clientId && !uuidPattern.test(clientId)) || (caseId && !uuidPattern.test(caseId)) || (recordType === 'payment' ? !uuidPattern.test(relatedInvoiceId) : Boolean(relatedInvoiceId))) {
    redirect('/workspace/finance?result=invalid')
  }

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const userId = context.session.user.id
      await setTenantContext(tx, userId, tenantId)

      if (clientId) {
        const [client] = await tx.select({ id: lawFirmClients.id }).from(lawFirmClients).where(and(
          eq(lawFirmClients.id, clientId), eq(lawFirmClients.tenantId, tenantId),
        )).limit(1)
        if (!client) throw new Error('invalid-client')
      }
      if (caseId) {
        const [legalCase] = await tx.select({ id: lawFirmCases.id }).from(lawFirmCases).where(and(
          eq(lawFirmCases.id, caseId), eq(lawFirmCases.tenantId, tenantId),
        )).limit(1)
        if (!legalCase) throw new Error('invalid-case')
      }

      let invoice: typeof lawFirmFinancialRecords.$inferSelect | undefined
      if (recordType === 'payment') {
        const [matchedInvoice] = await tx.select().from(lawFirmFinancialRecords).where(and(
          eq(lawFirmFinancialRecords.id, relatedInvoiceId),
          eq(lawFirmFinancialRecords.tenantId, tenantId),
          eq(lawFirmFinancialRecords.recordType, 'invoice'),
        )).limit(1).for('update')
        if (!matchedInvoice || !['issued', 'partial'].includes(matchedInvoice.status) || matchedInvoice.currency !== currency) throw new Error('invalid-invoice')
        const paidRows = await tx.select({ amount: lawFirmFinancialRecords.amount }).from(lawFirmFinancialRecords).where(and(
          eq(lawFirmFinancialRecords.tenantId, tenantId),
          eq(lawFirmFinancialRecords.relatedInvoiceId, relatedInvoiceId),
          eq(lawFirmFinancialRecords.recordType, 'payment'),
        ))
        const alreadyPaid = paidRows.reduce((sum, row) => sum + Number(row.amount), 0)
        if (alreadyPaid + amount > Number(matchedInvoice.amount) + 0.00001) throw new Error('payment-exceeds-balance')
        invoice = matchedInvoice
      }

      const recordClientId = recordType === 'payment' ? invoice?.clientId ?? null : clientId || null
      const recordCaseId = recordType === 'payment' ? invoice?.caseId ?? null : caseId || null
      const reference = `NSK-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`
      const [record] = await tx.insert(lawFirmFinancialRecords).values({
        tenantId,
        recordType,
        reference,
        description,
        category,
        amount,
        currency,
        status: recordType === 'payment' ? 'paid' : recordType === 'expense' ? 'pending' : 'issued',
        clientId: recordClientId,
        caseId: recordCaseId,
        relatedInvoiceId: recordType === 'payment' ? relatedInvoiceId : null,
        dueDate: dueDate || null,
        issuedAt: issuedAt || new Date().toISOString().slice(0, 10),
        paidAt: recordType === 'payment' ? new Date().toISOString().slice(0, 10) : null,
        paymentMethod: paymentMethod || null,
        counterparty: counterparty || null,
        notes,
        createdBy: userId,
      }).returning({ id: lawFirmFinancialRecords.id })

      if (recordType === 'payment' && invoice) {
        const paidRows = await tx.select({ amount: lawFirmFinancialRecords.amount }).from(lawFirmFinancialRecords).where(and(
          eq(lawFirmFinancialRecords.tenantId, tenantId),
          eq(lawFirmFinancialRecords.relatedInvoiceId, relatedInvoiceId),
          eq(lawFirmFinancialRecords.recordType, 'payment'),
        ))
        const totalPaid = paidRows.reduce((sum, row) => sum + Number(row.amount), 0)
        await tx.update(lawFirmFinancialRecords).set({ status: totalPaid >= Number(invoice.amount) ? 'paid' : 'partial', updatedAt: new Date() }).where(and(
          eq(lawFirmFinancialRecords.id, relatedInvoiceId), eq(lawFirmFinancialRecords.tenantId, tenantId),
        ))
      }

      await audit(tx, tenantId, userId, `finance.${recordType}.created`, record.id, { reference, amount, currency, clientId: recordClientId, caseId: recordCaseId })
    })
  } catch {
    redirect('/workspace/finance?result=save-error')
  }

  revalidatePath('/workspace/finance')
  redirect('/workspace/finance?result=record-created')
}

export async function updateFinancialStatus(formData: FormData) {
  const context = await requireWorkspacePermission('finance.manage')
  const id = field(formData, 'recordId', 36)
  const status = field(formData, 'status', 20)
  if (!uuidPattern.test(id) || !statuses.includes(status as (typeof statuses)[number])) redirect('/workspace/finance?result=invalid')

  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const userId = context.session.user.id
      await setTenantContext(tx, userId, tenantId)
      const [record] = await tx.update(lawFirmFinancialRecords).set({ status, updatedAt: new Date() }).where(and(
        eq(lawFirmFinancialRecords.id, id), eq(lawFirmFinancialRecords.tenantId, tenantId),
        eq(lawFirmFinancialRecords.recordType, 'expense'),
      )).returning({ id: lawFirmFinancialRecords.id, status: lawFirmFinancialRecords.status })
      if (!record) throw new Error('record-unavailable')
      await audit(tx, tenantId, userId, 'finance.expense.status_updated', id, { status })
    })
  } catch {
    redirect('/workspace/finance?result=update-error')
  }
  revalidatePath('/workspace/finance')
  redirect('/workspace/finance?result=status-updated')
}
