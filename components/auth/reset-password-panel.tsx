'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, CheckCircle2, Eye, EyeOff, LockKeyhole, ShieldAlert } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

export function ResetPasswordPanel({ token, error }: { token?: string; error?: string }) {
  const router = useRouter()
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [done, setDone] = useState(false)
  const [message, setMessage] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    const formData = new FormData(event.currentTarget)
    const newPassword = String(formData.get('newPassword') ?? '')
    const confirm = String(formData.get('confirm') ?? '')
    if (newPassword !== confirm) {
      setMessage('As palavras-passe não coincidem.')
      return
    }
    setSubmitting(true)
    try {
      const result = await authClient.resetPassword({ newPassword, token: token ?? '' })
      if (result.error) {
        setMessage('Não foi possível redefinir. O link pode ter expirado — peça um novo.')
        return
      }
      setDone(true)
    } catch {
      setMessage('O serviço está temporariamente indisponível. Tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <div className="auth-card">
        <div className="auth-heading">
          <span className="eyebrow">PALAVRA-PASSE ALTERADA</span>
          <h2><CheckCircle2 size={22} aria-hidden="true" /> Tudo pronto</h2>
          <p>A sua palavra-passe foi redefinida com sucesso. Já pode iniciar sessão com a nova palavra-passe.</p>
        </div>
        <button className="button-primary auth-submit" type="button" onClick={() => { router.push('/sign-in'); router.refresh() }}>
          Iniciar sessão <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    )
  }

  if (!token || error) {
    return (
      <div className="auth-card">
        <div className="auth-heading">
          <span className="eyebrow">LINK INVÁLIDO</span>
          <h2><ShieldAlert size={22} aria-hidden="true" /> Link inválido ou expirado</h2>
          <p>Este link de recuperação já não é válido. Peça um novo para continuar.</p>
        </div>
        <Link className="button-primary auth-submit" href="/recuperar-passe">
          Pedir novo link <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    )
  }

  return (
    <div className="auth-card">
      <div className="auth-heading">
        <span className="eyebrow">NOVA PALAVRA-PASSE</span>
        <h2><LockKeyhole size={22} aria-hidden="true" /> Escolha uma nova palavra-passe</h2>
        <p>Defina uma palavra-passe forte com pelo menos 8 caracteres.</p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="field-label" htmlFor="newPassword">
          Nova palavra-passe
          <span className="input-wrap"><LockKeyhole size={17} aria-hidden="true" /><input id="newPassword" name="newPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Mínimo de 8 caracteres" required minLength={8} maxLength={128} /><button className="password-toggle" type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
        </label>
        <label className="field-label" htmlFor="confirm">
          Confirmar palavra-passe
          <span className="input-wrap"><LockKeyhole size={17} aria-hidden="true" /><input id="confirm" name="confirm" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Repita a palavra-passe" required minLength={8} maxLength={128} /></span>
        </label>
        {message && <p className="form-message" role="alert">{message}</p>}
        <button className="button-primary auth-submit" type="submit" disabled={submitting}>
          {submitting ? 'A guardar…' : 'Redefinir palavra-passe'}
          {!submitting && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>
      <p className="auth-switch"><Link href="/sign-in">Voltar ao início de sessão</Link></p>
    </div>
  )
}