import { BrandMark } from '@/components/brand-mark'
import { RequestResetPanel } from '@/components/auth/request-reset-panel'

export const metadata = { title: 'Recuperar palavra-passe | NSIKU' }

export default function RecuperarPassePage() {
  return (
    <main className="auth-solo">
      <div className="auth-solo-inner">
        <BrandMark />
        <RequestResetPanel />
        <footer className="auth-solo-footer"><span>© 2026 NSIKU</span><span>PLATAFORMA JURÍDICA SEGURA</span></footer>
      </div>
    </main>
  )
}