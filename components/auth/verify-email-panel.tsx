'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, CheckCircle2, MailWarning } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

type VerifyEmailPanelProps = {
  email: string
  next?: string
  verified: boolean
  error?: string
}

const errorCopy: Record<string, string> = {
  TOKEN_EXPIRED: 'O link de confirmação expirou. Peça um novo e-mail abaixo.',
  INVALID_TOKEN: 'O link de confirmação é inválido. Peça um novo e-mail abaixo.',
  USER_NOT_FOUND: 'Não encontrámos uma conta com este e-mail.',
}

export function VerifyEmailPanel({ email, next, verified, error }: VerifyEmailPanelProps) {
  const router = useRouter()
  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState(false)
  const [message, setMessage] = useState('')
  const destination = next || '/workspace'

  useEffect(() => {
    if (verified && !error) {
      const timer = setTimeout(() => {
        router.push(destination)
        router.refresh()
      }, 1800)
      return () => clearTimeout(timer)
    }
  }, [verified, error, destination, router])

  async function handleResend() {
    if (!email) {
      setMessage('Indique o e-mail da conta para reenviar a confirmação.')
      return
    }
    setResending(true)
    setMessage('')
    try {
      const callbackURL = `/verificar-email?verified=1${next ? `&next=${encodeURIComponent(next)}` : ''}`
      const result = await authClient.sendVerificationEmail({ email, callbackURL })
      if (result.error) {
        setMessage('Não foi possível reenviar agora. Tente novamente dentro de instantes.')
      } else {
        setResent(true)
      }
    } catch {
      setMessage('O serviço está temporariamente indisponível. Tente novamente.')
    } finally {
      setResending(false)
    }
  }

  if (verified && !error) {
    return (
      <div className="auth-card">
        <div className="auth-heading">
          <span className="eyebrow">E-MAIL CONFIRMADO</span>
          <h2><CheckCircle2 size={22} aria-hidden="true" /> Tudo pronto</h2>
          <p>O seu e-mail foi verificado com sucesso. A encaminhar para o seu espaço…</p>
        </div>
        <Link className="button-primary auth-submit" href={destination}>
          Continuar <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    )
  }

  return (
    <div className="auth-card">
      <div className="auth-heading">
        <span className="eyebrow">CONFIRME O SEU E-MAIL</span>
        <h2><MailWarning size={22} aria-hidden="true" /> Verifique a sua caixa de entrada</h2>
        <p>
          {error
            ? errorCopy[error] ?? 'Não foi possível confirmar o e-mail. Peça um novo link abaixo.'
            : <>Enviámos um link de confirmação para <strong>{email || 'o seu e-mail'}</strong>. Abra-o para activar a conta. O link é válido por 1 hora.</>}
        </p>
      </div>
      {resent && <p className="form-message form-message--ok" role="status">Novo e-mail enviado. Verifique a sua caixa de entrada (e a pasta de spam).</p>}
      {message && <p className="form-message" role="alert">{message}</p>}
      <button className="button-primary auth-submit" type="button" onClick={handleResend} disabled={resending}>
        {resending ? 'A reenviar…' : 'Reenviar e-mail de confirmação'}
      </button>
      <p className="auth-switch">
        Já confirmou? <Link href={`/sign-in${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Iniciar sessão</Link>
      </p>
    </div>
  )
}