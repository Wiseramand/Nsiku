'use client'

import { useActionState, useState } from 'react'
import { GraduationCap, Mail, UserRound } from 'lucide-react'
import { createInvitation, type InvitationState } from '@/app/workspace/actions'
import { CopyInviteLink } from '@/components/workspace/copy-invite-link'
import { WhatsAppInviteLink } from '@/components/workspace/whatsapp-invite-link'

const initialState: InvitationState = { message: '' }

const roleHints: Record<string, string> = {
  managing_partner: 'Vê quase tudo: processos, clientes, finanças e equipa. Indicado para sócios.',
  administrative: 'Regista clientes e processos e trata de documentos. Sem acesso a finanças.',
  secretariat: 'Agenda, comunicações e apoio ao escritório. Sem gestão de equipa nem finanças.',
  associate_lawyer: 'Trabalha em processos, documentos e prazos. Sem finanças nem gestão da equipa.',
  trainee_lawyer: 'Como o advogado associado, mas sob supervisão de um patrono. Sem finanças.',
  finance: 'Vê apenas faturas, honorários e pagamentos.',
}

export function InvitationForm({
  roles,
  firmName,
  patronos,
}: {
  roles: { code: string; name: string; description: string | null }[]
  firmName: string
  patronos: { userId: string; name: string }[]
}) {
  const [state, formAction, isPending] = useActionState(createInvitation, initialState)
  const [selectedRole, setSelectedRole] = useState(roles[0]?.code ?? '')
  const roleHint = roleHints[selectedRole] ?? roles.find((role) => role.code === selectedRole)?.description ?? ''
  const isTrainee = selectedRole === 'trainee_lawyer'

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
      {isTrainee && (
        <fieldset className="invite-intern-fieldset">
          <legend><GraduationCap size={15} aria-hidden="true" /> Dados do estágio</legend>
          <p className="invite-role-hint">O prazo conta a partir da data de início. Quando terminar e o patrono avaliar como &ldquo;Apto&rdquo;, o estagiário é promovido automaticamente a Advogado.</p>
          <div className="members-invite-fields">
            <label className="field-label" htmlFor="invite-intern-start">
              Início do estágio
              <span className="input-wrap"><input id="invite-intern-start" name="internshipStartedAt" type="date" /></span>
            </label>
            <label className="field-label" htmlFor="invite-intern-duration">
              Duração (meses)
              <span className="input-wrap"><input id="invite-intern-duration" name="internshipDurationMonths" type="number" min={6} max={60} defaultValue={24} /></span>
            </label>
            <label className="field-label" htmlFor="invite-intern-card">
              N.º da cédula (opcional)
              <span className="input-wrap"><input id="invite-intern-card" name="barCardNumber" type="text" maxLength={60} placeholder="Ex.: OAA-EST-1234" /></span>
            </label>
            <label className="field-label" htmlFor="invite-intern-patrono">
              Patrono (advogado orientador)
              <span className="input-wrap"><select id="invite-intern-patrono" name="patronoUserId" defaultValue="">
                <option value="">Atribuir mais tarde</option>
                {patronos.map((patrono) => (
                  <option key={patrono.userId} value={patrono.userId}>{patrono.name}</option>
                ))}
              </select></span>
            </label>
          </div>
        </fieldset>
      )}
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