'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowRight, KeyRound, Mail } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

export function RequestResetPanel() {
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [message, setMessage] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setMessage('')
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim().toLowerCase()
    try {
      const result = await authClient.requestPasswordReset({ email, redirectTo: '/redefinir-passe' })
      if (result.error) {
        setMessage('Não foi possível processar o pedido. Tente novamente.')
        return
      }
      setSent(true)
    } catch {
      setMessage('O serviço está temporariamente indisponível. Tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  if (sent) {
    return (
      <div className="auth-card">
        <div className="auth-heading">
          <span className="eyebrow">PEDIDO RECEBIDO</span>
          <h2><Mail size={22} aria-hidden="true" /> Verifique o seu e-mail</h2>
          <p>Se existir uma conta NSIKU com esse endereço, enviámos um link para redefinir a palavra-passe. O link é válido por 1 hora.</p>
        </div>
        <p className="auth-switch"><Link href="/sign-in">Voltar ao início de sessão</Link></p>
      </div>
    )
  }

  return (
    <div className="auth-card">
      <div className="auth-heading">
        <span className="eyebrow">RECUPERAR ACESSO</span>
        <h2><KeyRound size={22} aria-hidden="true" /> Esqueceu a palavra-passe?</h2>
        <p>Indique o e-mail da sua conta e enviaremos um link seguro para escolher uma nova palavra-passe.</p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="field-label" htmlFor="email">
          E-mail da conta
          <span className="input-wrap"><Mail size={17} aria-hidden="true" /><input id="email" name="email" type="email" autoComplete="email" placeholder="nome@escritorio.ao" required maxLength={254} /></span>
        </label>
        {message && <p className="form-message" role="alert">{message}</p>}
        <button className="button-primary auth-submit" type="submit" disabled={submitting}>
          {submitting ? 'A enviar…' : 'Enviar link de recuperação'}
          {!submitting && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>
      <p className="auth-switch"><Link href="/sign-in">Voltar ao início de sessão</Link></p>
    </div>
  )
}