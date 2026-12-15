import Link from 'next/link'
import { ArrowUpRight, Hash, MessageCircle, Plus, Send, UsersRound } from 'lucide-react'
import { createChatGroup, sendChatMessage } from '@/app/workspace/chat/actions'

type ChatMember = { userId: string; name: string; email: string }
type ChatConversation = { id: string; name: string; participantNames: string[]; messageCount: number }
type ChatMessage = { id: string; senderId: string; senderName: string; body: string; createdAt: Date }

type InternalChatProps = {
  currentUserId: string
  conversations: ChatConversation[]
  selectedConversationId: string | null
  contacts: ChatMember[]
  messages: ChatMessage[]
  error?: string
}

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase()
}

function formatMessageDate(value: Date) {
  return new Intl.DateTimeFormat('pt-AO', { hour: '2-digit', minute: '2-digit' }).format(value)
}

export function InternalChat({ currentUserId, conversations, selectedConversationId, contacts, messages, error }: InternalChatProps) {
  const activeConversation = conversations.find(({ id }) => id === selectedConversationId)

  return (
    <section className="internal-chat" aria-label="Chat interno do escritório">
      <aside className="chat-rail" aria-label="Conversas e criação de grupos">
        <div className="chat-rail-heading">
          <div><span className="chat-section-label">ESPAÇO DA EQUIPA</span><h2>Conversas</h2></div>
          <span className="chat-conversation-count">{conversations.length}</span>
        </div>

        <div className="chat-conversation-list" aria-label="Lista de conversas">
          {conversations.length ? conversations.map((conversation) => {
            const active = conversation.id === selectedConversationId
            return (
              <Link
                key={conversation.id}
                href={`/workspace/chat?conversation=${conversation.id}`}
                className={`chat-conversation${active ? ' chat-conversation--active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                <span className="chat-conversation-icon"><Hash size={16} aria-hidden="true" /></span>
                <span className="chat-conversation-copy">
                  <strong>{conversation.name}</strong>
                  <small>{conversation.participantNames.slice(0, 3).join(', ') || 'Grupo do escritório'}</small>
                </span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            )
          }) : (
            <div className="chat-empty-list"><MessageCircle size={19} aria-hidden="true" /><span>Ainda não existem grupos.</span></div>
          )}
        </div>

        <details className="chat-create-panel" open={!conversations.length}>
          <summary><span><Plus size={15} aria-hidden="true" /> Criar grupo</span><span className="chat-create-count">{contacts.length} {contacts.length === 1 ? 'pessoa' : 'pessoas'}</span></summary>
          <form action={createChatGroup} className="chat-create-form">
            <label htmlFor="chat-group-name">Nome do grupo</label>
            <input id="chat-group-name" name="name" type="text" placeholder="Ex.: Equipa de contencioso" minLength={2} maxLength={80} required />
            <fieldset>
              <legend>Escolha quem deve participar</legend>
              {contacts.length ? contacts.map((contact) => (
                <label key={contact.userId} className="chat-contact-option">
                  <input type="checkbox" name="memberIds" value={contact.userId} />
                  <span className="chat-contact-avatar" aria-hidden="true">{initials(contact.name)}</span>
                  <span><strong>{contact.name}</strong><small>{contact.email}</small></span>
                </label>
              )) : <p className="chat-no-contacts">Não há outros membros activos para adicionar.</p>}
            </fieldset>
            <button className="button-primary chat-create-button" type="submit" disabled={!contacts.length}>Criar grupo <ArrowUpRight size={15} aria-hidden="true" /></button>
            {error === 'group' && <p className="chat-form-error" role="alert">Não foi possível criar o grupo. Confirme o nome e os participantes.</p>}
          </form>
        </details>
      </aside>

      <div className="chat-thread">
        {activeConversation ? (
          <>
            <header className="chat-thread-header">
              <span className="chat-thread-avatar"><Hash size={18} aria-hidden="true" /></span>
              <div className="chat-thread-heading"><span className="chat-section-label">GRUPO DO ESCRITÓRIO</span><h2>{activeConversation.name}</h2><p><UsersRound size={13} aria-hidden="true" /> {activeConversation.participantNames.join(', ')}</p></div>
              <Link className="chat-refresh-link" href={`/workspace/chat?conversation=${activeConversation.id}`} aria-label="Actualizar conversa">Actualizar</Link>
            </header>
            <div className="chat-transcript" aria-label={`Mensagens de ${activeConversation.name}`}>
              {messages.length ? messages.map((message) => {
                const ownMessage = message.senderId === currentUserId
                return (
                  <article key={message.id} className={`chat-message${ownMessage ? ' chat-message--own' : ''}`}>
                    <span className="chat-message-avatar" aria-hidden="true">{initials(message.senderName)}</span>
                    <div className="chat-message-content">
                      <div className="chat-message-meta"><strong>{ownMessage ? 'Você' : message.senderName}</strong><time dateTime={message.createdAt.toISOString()}>{formatMessageDate(message.createdAt)}</time></div>
                      <p>{message.body}</p>
                    </div>
                  </article>
                )
              }) : (
                <div className="chat-thread-empty"><span className="chat-empty-mark"><MessageCircle size={20} aria-hidden="true" /></span><strong>Comece a conversa</strong><p>Partilhe um ponto de situação ou uma nota com este grupo.</p></div>
              )}
            </div>
            <form action={sendChatMessage} className="chat-composer">
              <input type="hidden" name="conversationId" value={activeConversation.id} />
              <label className="sr-only" htmlFor="chat-message-body">Escreva uma mensagem</label>
              <textarea id="chat-message-body" name="body" rows={2} maxLength={2000} placeholder="Escreva uma mensagem para o grupo…" required />
              {error === 'message' && <p className="chat-form-error" role="alert">A mensagem não foi enviada. Tente novamente.</p>}
              <button className="button-primary chat-send-button" type="submit"><span>Enviar</span><Send size={15} aria-hidden="true" /></button>
            </form>
          </>
        ) : (
          <div className="chat-welcome-empty">
            <span className="chat-empty-mark"><MessageCircle size={22} aria-hidden="true" /></span>
            <span className="chat-section-label">COMUNICAÇÃO INTERNA</span>
            <h2>Converse com a sua equipa.</h2>
            <p>Crie um grupo para reunir colegas à volta de um processo, departamento ou assunto do escritório.</p>
            <div className="chat-welcome-tip"><UsersRound size={16} aria-hidden="true" /><span>As conversas ficam acessíveis apenas aos membros adicionados.</span></div>
          </div>
        )}
      </div>
    </section>
  )
}
