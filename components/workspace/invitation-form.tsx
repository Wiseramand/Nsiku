'use client'

import { useActionState } from 'react'
import { Mail, UserRound } from 'lucide-react'
import { createInvitation, type InvitationState } from '@/app/workspace/actions'

const initialState: InvitationState = { message: '' }

export function InvitationForm({ roles }: { roles: { code: string; name: string }[] }) {
  const [state, formAction, isPending] = useActionState(createInvitation, initialState)

  return (
    <form className="invitation-form" action={formAction}>
      <div className="management-card-heading">
        <div>
          <span className="management-card-kicker">CONVITE</span>
          <h2>Convidar para a equipa</h2>
        </div>
      </div>
      <p className="members-invite-note">A pessoa entra na lista de pessoal com o papel inicial. Cargo, departamento e supervisão ficam para depois, nesta página. O administrador do escritório não é atribuído por convite.</p>
      <div className="members-invite-fields">
        <label className="field-label" htmlFor="invite-email">
          E-mail
          <span className="input-wrap"><Mail size={17} aria-hidden="true" /><input id="invite-email" name="email" type="email" autoComplete="email" placeholder="nome@escritorio.ao" required maxLength={254} /></span>
        </label>
        <label className="field-label" htmlFor="invite-role">
          Papel inicial
          <span className="input-wrap"><UserRound size={17} aria-hidden="true" /><select id="invite-role" name="role" defaultValue={roles[0]?.code} required>
            {roles.map((role) => (
              <option key={role.code} value={role.code}>{role.name}</option>
            ))}
          </select></span>
        </label>
      </div>
      {state.inviteUrl && (
        <label className="field-label" htmlFor="invite-url">
          Link do convite
          <input id="invite-url" className="invite-link-field" readOnly value={state.inviteUrl} onFocus={(event) => event.currentTarget.select()} />
        </label>
      )}
      {state.message && <p className={state.inviteUrl ? 'management-result' : 'form-message'} role={state.inviteUrl ? 'status' : 'alert'}>{state.message}</p>}
      <button className="button-primary auth-submit" type="submit" disabled={isPending || roles.length === 0}>
        {isPending ? 'A criar convite…' : 'Criar convite'}
      </button>
    </form>
  )
}
