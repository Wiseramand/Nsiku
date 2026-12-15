'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

type AuthFormProps = { mode: 'sign-in' | 'sign-up'; redirectTo?: string; clientPortal?: boolean }

export function AuthForm({ mode, redirectTo, clientPortal = false }: AuthFormProps) {
  const router = useRouter()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const isSignUp = mode === 'sign-up'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setIsSubmitting(true)
    const formData = new FormData(event.currentTarget)
    const email = String(formData.get('email') ?? '').trim().toLowerCase()
    const password = String(formData.get('password') ?? '')

    try {
      if (isSignUp) {
        const verifyCallback = `/verificar-email?verified=1${redirectTo ? `&next=${encodeURIComponent(redirectTo)}` : ''}`
        const result = await authClient.signUp.email({
          name: String(formData.get('name') ?? '').trim(),
          email,
          password,
          callbackURL: verifyCallback,
        })
        if (result.error) {
          setMessage('Não foi possível validar os dados. Verifique-os e tente novamente.')
          return
        }
        // Sem token = verificação de e-mail exigida (Resend activo). O link de
        // confirmação foi enviado; encaminhamos para a página de verificação.
        if (result.data && result.data.token === null) {
          router.push(`/verificar-email?email=${encodeURIComponent(email)}${redirectTo ? `&next=${encodeURIComponent(redirectTo)}` : ''}`)
          return
        }
      } else {
        const result = await authClient.signIn.email({ email, password })
        if (result.error) {
          if (result.error.code === 'EMAIL_NOT_VERIFIED') {
            router.push(`/verificar-email?email=${encodeURIComponent(email)}${redirectTo ? `&next=${encodeURIComponent(redirectTo)}` : ''}`)
            return
          }
          setMessage('Não foi possível validar os dados. Verifique-os e tente novamente.')
          return
        }
        if (result.data && 'twoFactorRedirect' in result.data && result.data.twoFactorRedirect) {
          router.push(`/verificar-2fa${redirectTo ? `?next=${encodeURIComponent(redirectTo)}` : ''}`)
          return
        }
      }

      router.push(redirectTo || '/workspace')
      router.refresh()
    } catch {
      setMessage('O serviço está temporariamente indisponível. Tente novamente.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      {isSignUp && (
        <label className="field-label" htmlFor="name">
          Nome completo
          <span className="input-wrap"><UserRound size={17} aria-hidden="true" /><input id="name" name="name" type="text" autoComplete="name" placeholder="Ex.: Ana Manuel" required minLength={2} maxLength={120} /></span>
        </label>
      )}
      <label className="field-label" htmlFor="email">
        {clientPortal ? 'O seu e-mail' : 'E-mail profissional'}
        <span className="input-wrap"><Mail size={17} aria-hidden="true" /><input id="email" name="email" type="email" autoComplete="email" placeholder={clientPortal ? 'nome@exemplo.ao' : 'nome@escritorio.ao'} required maxLength={254} /></span>
      </label>
      <label className="field-label" htmlFor="password">
        Palavra-passe
        <span className="input-wrap"><LockKeyhole size={17} aria-hidden="true" /><input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={isSignUp ? 'new-password' : 'current-password'} placeholder={isSignUp ? 'Mínimo de 8 caracteres' : 'Introduza a sua palavra-passe'} required minLength={8} maxLength={128} /><button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
      </label>
      {message && <p className="form-message" role="alert">{message}</p>}
      <button className="button-primary auth-submit" type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'A processar…' : clientPortal ? 'Entrar no portal' : isSignUp ? 'Criar conta segura' : 'Entrar no espaço'}
        {!isSubmitting && <ArrowRight size={17} aria-hidden="true" />}
      </button>
      {!isSignUp && !clientPortal && (
        <p className="auth-forgot"><Link href="/recuperar-passe">Esqueceu a palavra-passe?</Link></p>
      )}
      {clientPortal ? (
        <p className="auth-switch">O acesso ao portal é activado pelo seu escritório através de um link de convite.</p>
      ) : (
        <p className="auth-switch">
          {isSignUp ? 'Já tem uma conta?' : 'Ainda não tem uma conta?'}{' '}
          <Link href={isSignUp ? '/sign-in' : '/sign-up'}>{isSignUp ? 'Iniciar sessão' : 'Criar conta'}</Link>
        </p>
      )}
    </form>
  )
}
