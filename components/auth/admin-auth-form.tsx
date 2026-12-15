'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

export function AdminAuthForm() {
  const router = useRouter()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setIsSubmitting(true)
    const formData = new FormData(event.currentTarget)
    const email = String(formData.get('email') ?? '').trim().toLowerCase()
    const password = String(formData.get('password') ?? '')

    try {
      const result = await authClient.signIn.email({ email, password })

      if (result.error) {
        setMessage('Não foi possível validar os dados. Verifique-os e tente novamente.')
        return
      }

      // Verificar se é admin da plataforma
      try {
        const response = await fetch('/api/platform-admin/check', { method: 'GET' })
        if (response.ok) {
          router.push('/platform-admin')
          router.refresh()
        } else if (response.status === 403) {
          // Não é admin - fazer logout
          await authClient.signOut()
          setMessage('Acesso restrito. Esta conta não tem permissões de administração da plataforma.')
          return
        } else {
          throw new Error('Erro ao verificar permissões')
        }
      } catch (error) {
        console.error('Erro ao verificar admin:', error)
        setMessage('Erro ao verificar permissões. Tente novamente.')
        return
      }
    } catch {
      setMessage('O serviço está temporariamente indisponível. Tente novamente.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label className="field-label" htmlFor="email">
        E-mail profissional
        <span className="input-wrap"><Mail size={17} aria-hidden="true" /><input id="email" name="email" type="email" autoComplete="email" placeholder="admin@nsiku.ao" required maxLength={254} /></span>
      </label>
      <label className="field-label" htmlFor="password">
        Palavra-passe
        <span className="input-wrap"><LockKeyhole size={17} aria-hidden="true" /><input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Introduza a sua palavra-passe" required minLength={8} maxLength={128} /><button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
      </label>
      {message && <p className="form-message" role="alert">{message}</p>}
      <button className="button-primary auth-submit" type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'A validar…' : 'Aceder ao painel'}
        {!isSubmitting && <ArrowRight size={17} aria-hidden="true" />}
      </button>
    </form>
  )
}
