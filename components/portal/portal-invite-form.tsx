'use client'

import { useActionState, useState } from 'react'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { acceptClientPortalInvite, type PortalInviteState } from '@/app/portal/actions'

const initialState: PortalInviteState = { message: '' }

export function PortalInviteForm({ token, needsPassword }: { token: string; needsPassword: boolean }) {
  const [state, formAction, isPending] = useActionState(acceptClientPortalInvite, initialState)
  const [showPassword, setShowPassword] = useState(false)

  return (
    <form className="auth-form" action={formAction}>
      <input type="hidden" name="portalToken" value={token} />
      {needsPassword && (
        <label className="field-label" htmlFor="portal-password">
          Escolha uma palavra-passe
          <span className="input-wrap"><LockKeyhole size={17} aria-hidden="true" /><input id="portal-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Mínimo de 8 caracteres" required minLength={8} maxLength={128} /><button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
        </label>
      )}
      {state.message && <p className="form-message" role="alert">{state.message}</p>}
      {state.signInUrl && <a className="button-secondary" href={state.signInUrl}>Iniciar sessão para concluir</a>}
      <button className="button-primary auth-submit" type="submit" disabled={isPending}>
        {isPending ? 'A preparar o seu acesso…' : needsPassword ? 'Criar acesso e entrar' : 'Concluir e entrar no portal'}
      </button>
      {needsPassword && <p className="auth-switch">É só isto. Depois entra sempre com o seu e-mail e esta palavra-passe.</p>}
    </form>
  )
}