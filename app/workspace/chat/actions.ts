'use server'

import { and, eq, inArray } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import {
  lawFirmChatConversations,
  lawFirmChatMembers,
  lawFirmChatMessages,
  lawFirmMemberProfiles,
  lawFirmMemberships,
} from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

const chatPath = '/workspace/chat'
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function textField(formData: FormData, name: string, maxLength: number) {
  return String(formData.get(name) ?? '').trim().slice(0, maxLength)
}

export async function createChatGroup(formData: FormData) {
  const context = await requireWorkspacePermission('chat.read')
  const name = textField(formData, 'name', 80)
  const memberIds = [...new Set(formData.getAll('memberIds').map((value) => String(value).trim()).filter((value) => value && value !== context.session.user.id))].slice(0, 30)

  if (name.length < 2 || !memberIds.length || memberIds.some((id) => id.length > 255)) {
    redirect(`${chatPath}?error=group`)
  }

  let conversationId = ''
  try {
    await db.transaction(async (tx) => {
      const tenantId = context.workspace.tenantId
      const userId = context.session.user.id
      await setTenantContext(tx, userId, tenantId)
      const activeMembers = await tx
        .select({ userId: lawFirmMemberships.userId })
        .from(lawFirmMemberships)
        .innerJoin(
          lawFirmMemberProfiles,
          and(
            eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
            eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
            eq(lawFirmMemberProfiles.status, 'active'),
          ),
        )
        .where(and(eq(lawFirmMemberships.tenantId, tenantId), inArray(lawFirmMemberships.userId, memberIds)))

      if (activeMembers.length !== memberIds.length) throw new Error('invalid-members')

      const [conversation] = await tx
        .insert(lawFirmChatConversations)
        .values({ tenantId, name, kind: 'group', createdBy: userId })
        .returning({ id: lawFirmChatConversations.id })
      conversationId = conversation.id
      await tx.insert(lawFirmChatMembers).values(
        [userId, ...memberIds].map((memberId) => ({ tenantId, conversationId, userId: memberId })),
      )
    })
  } catch {
    redirect(`${chatPath}?error=group`)
  }

  revalidatePath(chatPath)
  redirect(`${chatPath}?conversation=${conversationId}`)
}

export async function sendChatMessage(formData: FormData) {
  const context = await requireWorkspacePermission('chat.read')
  const conversationId = textField(formData, 'conversationId', 36)
  const body = textField(formData, 'body', 2000)
  if (!uuidPattern.test(conversationId) || !body) redirect(`${chatPath}?error=message`)

  await db.transaction(async (tx) => {
    const tenantId = context.workspace.tenantId
    const userId = context.session.user.id
    await setTenantContext(tx, userId, tenantId)
    const [membership] = await tx
      .select({ id: lawFirmChatMembers.id })
      .from(lawFirmChatMembers)
      .where(and(
        eq(lawFirmChatMembers.tenantId, tenantId),
        eq(lawFirmChatMembers.conversationId, conversationId),
        eq(lawFirmChatMembers.userId, userId),
      ))
      .limit(1)

    if (!membership) throw new Error('conversation-unavailable')
    await tx.insert(lawFirmChatMessages).values({ tenantId, conversationId, senderId: userId, body })
  })

  revalidatePath(chatPath)
}
