'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, KeyRound, ShieldCheck } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_CODE: 'Código incorrecto. Verifique o código na sua aplicação de autenticação e tente novamente.',
  INVALID_BACKUP_CODE: 'Código de recuperação inválido ou já utilizado.',
  INVALID_TWO_FACTOR_COOKIE: 'A verificação expirou. Inicie sessão novamente para receber um novo desafio.',
  ACCOUNT_TEMPORARILY_LOCKED: 'Demasiadas tentativas falhadas. A conta está temporariamente bloqueada — tente novamente dentro de 15 minutos.',
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: 'Demasiadas tentativas. Aguarde um momento antes de tentar novamente.',
}

export function TwoFactorForm({ next }: { next?: string }) {
  const router = useRouter()
  const [mode, setMode] = useState<'totp' | 'backup'>('totp')
  const [code, setCode] = useState('')
  const [trustDevice, setTrustDevice] = useState(false)
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setIsSubmitting(true)
    try {
      const result = mode === 'totp'
        ? await authClient.twoFactor.verifyTotp({ code: code.trim(), trustDevice })
        : await authClient.twoFactor.verifyBackupCode({ code: code.trim(), trustDevice })
      if (result.error) {
        setMessage(ERROR_MESSAGES[result.error.code ?? ''] ?? 'Não foi possível verificar o código. Tente novamente.')
        return
      }
      router.push(next || '/workspace')
      router.refresh()
    } catch {
      setMessage('O serviço está temporariamente indisponível. Tente novamente.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="auth-card">
      <div className="auth-heading">
        <span className="eyebrow">VERIFICAÇÃO DE DOIS FACTORES</span>
        <h2>Confirme que é você.</h2>
        <p>
          {mode === 'totp'
            ? 'Introduza o código de 6 dígitos da sua aplicação de autenticação (Google Authenticator, Authy, 1Password…).'
            : 'Introduza um dos códigos de recuperação que guardou ao activar a verificação de dois factores. Cada código só pode ser usado uma vez.'}
        </p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="field-label" htmlFor="two-factor-code">
          {mode === 'totp' ? 'Código de autenticação' : 'Código de recuperação'}
          <span className="input-wrap">
            {mode === 'totp' ? <ShieldCheck size={17} aria-hidden="true" /> : <KeyRound size={17} aria-hidden="true" />}
            <input
              id="two-factor-code"
              name="code"
              type="text"
              inputMode={mode === 'totp' ? 'numeric' : 'text'}
              autoComplete="one-time-code"
              placeholder={mode === 'totp' ? '000000' : 'xxxxx-xxxxx'}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              required
              maxLength={mode === 'totp' ? 6 : 32}
            />
          </span>
        </label>
        <label className="field-label" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={trustDevice} onChange={(event) => setTrustDevice(event.target.checked)} />
          Confiar neste dispositivo durante 30 dias
        </label>
        {message && <p className="form-message" role="alert">{message}</p>}
        <button className="button-primary auth-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'A verificar…' : 'Confirmar e entrar'}
          {!isSubmitting && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>
      <p className="auth-switch">
        {mode === 'totp' ? 'Perdeu o acesso à aplicação?' : 'Tem a aplicação de autenticação?'}{' '}
        <button
          type="button"
          className="auth-link-button"
          onClick={() => { setMode(mode === 'totp' ? 'backup' : 'totp'); setCode(''); setMessage('') }}
        >
          {mode === 'totp' ? 'Usar um código de recuperação' : 'Usar o código da aplicação'}
        </button>
      </p>
      <p className="auth-switch"><Link href="/sign-in">Voltar a iniciar sessão</Link></p>
    </div>
  )
}