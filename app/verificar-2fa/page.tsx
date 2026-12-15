import { BrandMark } from '@/components/brand-mark'
import { TwoFactorForm } from '@/components/auth/two-factor-form'

export const metadata = { title: 'Verificação de dois factores | NSIKU' }

export default async function Verificar2FAPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  const safeNext = next && /^\/(workspace|convite\/[0-9a-f-]{36}|portal)/i.test(next) ? next : undefined

  return (
    <main className="auth-solo">
      <div className="auth-solo-inner">
        <BrandMark />
        <TwoFactorForm next={safeNext} />
        <footer className="auth-solo-footer"><span>© 2026 NSIKU</span><span>PLATAFORMA JURÍDICA SEGURA</span></footer>
      </div>
    </main>
  )
}