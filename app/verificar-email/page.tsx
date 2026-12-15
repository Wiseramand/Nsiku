import { BrandMark } from '@/components/brand-mark'
import { VerifyEmailPanel } from '@/components/auth/verify-email-panel'

export const metadata = { title: 'Verificar e-mail | NSIKU' }

export default async function VerificarEmailPage({ searchParams }: { searchParams: Promise<{ email?: string; next?: string; verified?: string; error?: string }> }) {
  const { email, next, verified, error } = await searchParams
  const safeNext = next && /^\/(workspace|convite\/[0-9a-f-]{36}|portal)/i.test(next) ? next : undefined

  return (
    <main className="auth-solo">
      <div className="auth-solo-inner">
        <BrandMark />
        <VerifyEmailPanel email={email ?? ''} next={safeNext} verified={verified === '1'} error={error} />
        <footer className="auth-solo-footer"><span>© 2026 NSIKU</span><span>PLATAFORMA JURÍDICA SEGURA</span></footer>
      </div>
    </main>
  )
}