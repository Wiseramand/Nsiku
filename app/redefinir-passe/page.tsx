import { BrandMark } from '@/components/brand-mark'
import { ResetPasswordPanel } from '@/components/auth/reset-password-panel'

export const metadata = { title: 'Redefinir palavra-passe | NSIKU' }

export default async function RedefinirPassePage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams
  return (
    <main className="auth-solo">
      <div className="auth-solo-inner">
        <BrandMark />
        <ResetPasswordPanel token={token} error={error} />
        <footer className="auth-solo-footer"><span>© 2026 NSIKU</span><span>PLATAFORMA JURÍDICA SEGURA</span></footer>
      </div>
    </main>
  )
}