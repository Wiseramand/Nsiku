'use client'

import { useActionState, useState } from 'react'
import { Mail, UserRound } from 'lucide-react'
import { createInvitation, type InvitationState } from '@/app/workspace/actions'
import { CopyInviteLink } from '@/components/workspace/copy-invite-link'
import { WhatsAppInviteLink } from '@/components/workspace/whatsapp-invite-link'

const initialState: InvitationState = { message: '' }

const roleHints: Record<string, string> = {
  managing_partner: 'Vê quase tudo: processos, clientes, finanças e equipa. Indicado para sócios.',
  administrative: 'Regista clientes e processos e trata de documentos. Sem acesso a finanças.',
  secretariat: 'Agenda, comunicações e apoio ao escritório. Sem gestão de equipa nem finanças.',
  associate_lawyer: 'Trabalha em processos, documentos e prazos. Sem finanças nem gestão da equipa.',
  trainee_lawyer: 'Como o advogado associado, mas sob supervisão. Sem finanças.',
  finance: 'Vê apenas faturas, honorários e pagamentos.',
}

export function InvitationForm({
  roles,
  firmName,
}: {
  roles: { code: string; name: string; description: string | null }[]
  firmName: string
}) {
  const [state, formAction, isPending] = useActionState(createInvitation, initialState)
  const [selectedRole, setSelectedRole] = useState(roles[0]?.code ?? '')
  const roleHint = roleHints[selectedRole] ?? roles.find((role) => role.code === selectedRole)?.description ?? ''

  return (
    <form className="invitation-form" action={formAction}>
      <div className="management-card-heading">
        <div>
          <span className="management-card-kicker">CONVITE</span>
          <h2>Convidar para a equipa</h2>
        </div>
      </div>
      <p className="members-invite-note">
        Escreva o e-mail da pessoa e escolha o que ela pode fazer. Depois envie o link por WhatsApp ou copie-o.
        Para convidar várias pessoas de uma vez, separe os e-mails por vírgula.
      </p>
      <div className="members-invite-fields">
        <label className="field-label" htmlFor="invite-email">
          E-mail (um ou vários)
          <span className="input-wrap"><Mail size={17} aria-hidden="true" /><input id="invite-email" name="email" type="text" inputMode="email" autoComplete="off" placeholder="nome@escritorio.ao, outro@escritorio.ao" required /></span>
        </label>
        <label className="field-label" htmlFor="invite-role">
          O que esta pessoa pode fazer
          <span className="input-wrap"><UserRound size={17} aria-hidden="true" /><select id="invite-role" name="role" value={selectedRole} onChange={(event) => setSelectedRole(event.target.value)} required>
            {roles.map((role) => (
              <option key={role.code} value={role.code}>{role.name}</option>
            ))}
          </select></span>
        </label>
      </div>
      {roleHint && <p className="invite-role-hint">{roleHint}</p>}
      {state.invites && state.invites.length > 0 && (
        <div className="pending-invites invite-results">
          <span className="management-card-kicker">LINKS PRONTOS A ENVIAR</span>
          <ul>
            {state.invites.map((invite) => (
              <li key={invite.email}>
                <div>
                  <strong>{invite.email}</strong>
                  <input className="invite-link-field" readOnly value={invite.url} onFocus={(event) => event.currentTarget.select()} aria-label={`Link do convite para ${invite.email}`} />
                </div>
                <div className="pending-invite-actions">
                  <WhatsAppInviteLink url={invite.url} firmName={firmName} />
                  <CopyInviteLink value={invite.url} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {state.message && <p className={state.invites ? 'management-result' : 'form-message'} role={state.invites ? 'status' : 'alert'}>{state.message}</p>}
      <button className="button-primary auth-submit" type="submit" disabled={isPending || roles.length === 0}>
        {isPending ? 'A criar convites…' : 'Criar convite'}
      </button>
    </form>
  )
}