import { and, desc, eq, inArray } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { InternalChat } from '@/components/workspace/internal-chat'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import { db } from '@/lib/db'
import {
  lawFirmChatConversations,
  lawFirmChatMembers,
  lawFirmChatMessages,
  lawFirmMemberProfiles,
  lawFirmMemberships,
  user as userTable,
} from '@/lib/db/schema'
import { setTenantContext } from '@/lib/tasks'
import { requireWorkspacePermission } from '@/lib/workspace-context'

export const metadata = { title: 'Chat interno | NSIKU' }

type SearchParams = Promise<{ conversation?: string; error?: string }>

export default async function InternalChatPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await requireWorkspacePermission('chat.read')
  const params = await searchParams
  const data = await db.transaction(async (tx) => {
    const tenantId = context.workspace.tenantId
    const userId = context.session.user.id
    await setTenantContext(tx, userId, tenantId)

    const conversations = await tx
      .select({ id: lawFirmChatConversations.id, name: lawFirmChatConversations.name })
      .from(lawFirmChatConversations)
      .innerJoin(lawFirmChatMembers, and(
        eq(lawFirmChatMembers.tenantId, lawFirmChatConversations.tenantId),
        eq(lawFirmChatMembers.conversationId, lawFirmChatConversations.id),
      ))
      .where(and(
        eq(lawFirmChatConversations.tenantId, tenantId),
        eq(lawFirmChatMembers.userId, userId),
      ))
      .orderBy(desc(lawFirmChatConversations.createdAt))

    const contacts = await tx
      .select({ userId: lawFirmMemberships.userId, name: userTable.name, email: userTable.email })
      .from(lawFirmMemberships)
      .innerJoin(userTable, eq(userTable.id, lawFirmMemberships.userId))
      .innerJoin(lawFirmMemberProfiles, and(
        eq(lawFirmMemberProfiles.tenantId, lawFirmMemberships.tenantId),
        eq(lawFirmMemberProfiles.userId, lawFirmMemberships.userId),
        eq(lawFirmMemberProfiles.status, 'active'),
      ))
      .where(eq(lawFirmMemberships.tenantId, tenantId))
      .orderBy(userTable.name)

    const conversationIds = conversations.map(({ id }) => id)
    const participants = conversationIds.length
      ? await tx
          .select({ conversationId: lawFirmChatMembers.conversationId, name: userTable.name })
          .from(lawFirmChatMembers)
          .innerJoin(userTable, eq(userTable.id, lawFirmChatMembers.userId))
          .where(and(eq(lawFirmChatMembers.tenantId, tenantId), inArray(lawFirmChatMembers.conversationId, conversationIds)))
      : []
    const conversationList = conversations.map((conversation) => ({
      ...conversation,
      participantNames: participants.filter((participant) => participant.conversationId === conversation.id).map(({ name }) => name),
      messageCount: 0,
    }))
    const selectedConversation = conversationList.find(({ id }) => id === params.conversation) ?? conversationList[0] ?? null
    const messages = selectedConversation
      ? await tx
          .select({
            id: lawFirmChatMessages.id,
            senderId: lawFirmChatMessages.senderId,
            senderName: userTable.name,
            body: lawFirmChatMessages.body,
            createdAt: lawFirmChatMessages.createdAt,
          })
          .from(lawFirmChatMessages)
          .innerJoin(userTable, eq(userTable.id, lawFirmChatMessages.senderId))
          .where(and(
            eq(lawFirmChatMessages.tenantId, tenantId),
            eq(lawFirmChatMessages.conversationId, selectedConversation.id),
          ))
          .orderBy(desc(lawFirmChatMessages.createdAt))
          .limit(100)
      : []

    return {
      conversations: conversationList,
      selectedConversationId: selectedConversation?.id ?? null,
      contacts: contacts.filter(({ userId: contactId }) => contactId !== userId),
      messages: messages.reverse(),
    }
  })

  if (!context.workspace.firm) notFound()
  return (
    <WorkspaceShell user={{ id: context.session.user.id, name: context.session.user.name, email: context.session.user.email }} firm={context.workspace.firm} permissions={context.permissions}>
      <div className="workspace-heading chat-page-heading">
        <div><span className="eyebrow">COMUNICAÇÃO INTERNA</span><h1>Uma equipa, uma conversa.</h1><p>Coordene o trabalho do escritório em grupos privados e organizados.</p></div>
        <span className="date-chip">{data.conversations.length} {data.conversations.length === 1 ? 'GRUPO' : 'GRUPOS'}</span>
      </div>
      <InternalChat
        currentUserId={context.session.user.id}
        conversations={data.conversations}
        selectedConversationId={data.selectedConversationId}
        contacts={data.contacts}
        messages={data.messages}
        error={params.error}
      />
    </WorkspaceShell>
  )
}
