'use client'

import { useState, type FormEvent } from 'react'
import { useActionState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { acceptInvitation, type InvitationState } from '@/app/workspace/actions'
import { LeaveSessionButton } from '@/components/auth/leave-session-button'
import { authClient } from '@/lib/auth-client'

const initialState: InvitationState = { message: '' }

export function InvitationJoin({
  token,
  email,
  firmName,
  roleName,
  mode,
}: {
  token: string
  email: string
  firmName: string
  roleName: string
  mode: 'accept' | 'join' | 'mismatch'
}) {
  const router = useRouter()
  const [accountMode, setAccountMode] = useState<'sign-up' | 'sign-in'>('sign-up')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [acceptState, acceptAction, isAccepting] = useActionState(acceptInvitation, initialState)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setIsSubmitting(true)
    const formData = new FormData(event.currentTarget)
    const submittedEmail = String(formData.get('email') ?? '').trim().toLowerCase()
    const password = String(formData.get('password') ?? '')

    try {
      const result = accountMode === 'sign-up'
        ? await authClient.signUp.email({
            name: String(formData.get('name') ?? '').trim(),
            email: submittedEmail,
            password,
          })
        : await authClient.signIn.email({ email: submittedEmail, password })

      if (result.error) {
        setMessage(accountMode === 'sign-up'
          ? 'Não foi possível criar a conta. Se já existe, inicie sessão com o e-mail do convite.'
          : 'Não foi possível iniciar sessão. Verifique o e-mail e a palavra-passe.')
        return
      }

      const acceptForm = new FormData()
      acceptForm.set('invitationToken', token)
      const accepted = await acceptInvitation(initialState, acceptForm)
      if (accepted?.message) {
        setMessage(accepted.message)
        router.refresh()
      }
    } catch {
      setMessage('O serviço está temporariamente indisponível. Tente novamente.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="auth-card">
      <div className="auth-heading">
        <span className="eyebrow">CONVITE PARA A EQUIPA</span>
        <h2>{firmName}</h2>
        <p>O papel inicial é {roleName}. O convite é para {email}.</p>
      </div>
      {mode === 'mismatch' && (
        <>
          <p className="form-message" role="alert">A sessão actual usa outro e-mail. Saia e entre com {email}.</p>
          <LeaveSessionButton label="Sair e usar o e-mail do convite" />
        </>
      )}
      {mode === 'accept' && (
        <form action={acceptAction}>
          <input type="hidden" name="invitationToken" value={token} />
          {acceptState.message && <p className="form-message" role="alert">{acceptState.message}</p>}
          <button className="button-primary auth-submit" type="submit" disabled={isAccepting}>
            {isAccepting ? 'A entrar na equipa…' : 'Aceitar e entrar'}
            {!isAccepting && <ArrowRight size={17} aria-hidden="true" />}
          </button>
        </form>
      )}
      {mode === 'join' && (
        <form className="auth-form" onSubmit={handleSubmit}>
          {accountMode === 'sign-up' && (
            <label className="field-label" htmlFor="invite-name">
              Nome completo
              <span className="input-wrap"><UserRound size={17} aria-hidden="true" /><input id="invite-name" name="name" type="text" autoComplete="name" placeholder="Ex.: Ana Manuel" required minLength={2} maxLength={120} /></span>
            </label>
          )}
          <label className="field-label" htmlFor="invite-email">
            E-mail do convite
            <span className="input-wrap"><Mail size={17} aria-hidden="true" /><input id="invite-email" name="email" type="email" autoComplete="email" value={email} readOnly required maxLength={254} /></span>
          </label>
          <label className="field-label" htmlFor="invite-password">
            Palavra-passe
            <span className="input-wrap"><LockKeyhole size={17} aria-hidden="true" /><input id="invite-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={accountMode === 'sign-up' ? 'new-password' : 'current-password'} placeholder={accountMode === 'sign-up' ? 'Mínimo de 8 caracteres' : 'Introduza a sua palavra-passe'} required minLength={8} maxLength={128} /><button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
          </label>
          {message && <p className="form-message" role="alert">{message}</p>}
          <button className="button-primary auth-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'A processar…' : accountMode === 'sign-up' ? 'Criar conta e entrar' : 'Iniciar sessão e entrar'}
            {!isSubmitting && <ArrowRight size={17} aria-hidden="true" />}
          </button>
          <p className="auth-switch">
            <button className="invite-mode-switch" type="button" onClick={() => { setAccountMode((current) => current === 'sign-up' ? 'sign-in' : 'sign-up'); setMessage('') }}>
              {accountMode === 'sign-up' ? 'Já tenho conta' : 'Ainda não tenho conta'}
            </button>
          </p>
        </form>
      )}
    </div>
  )
}
