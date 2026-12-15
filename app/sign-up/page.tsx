import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { BrandMark } from '@/components/brand-mark'
import { AuthForm } from '@/components/auth/auth-form'
import { auth } from '@/lib/auth'

export const metadata = { title: 'Criar conta | NSIKU' }

export default async function SignUpPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user) redirect('/workspace')

  return (
    <main className="auth-layout">
      <section className="auth-story" aria-label="Sobre a NSIKU">
        <div className="auth-story-top"><BrandMark /></div>
        <div className="story-copy">
          <span className="eyebrow"><span className="eyebrow-line" /> O SEU ESPAÇO JURÍDICO</span>
          <h1>Uma plataforma.<br /><span>Muitas possibilidades.</span></h1>
          <p>Crie um espaço de trabalho seguro para a sua equipa e construa uma prática jurídica mais eficiente.</p>
        </div>
        <div className="story-footer"><span>ANGOLA · DESDE 2026</span><span>CONFIDENCIALIDADE EM PRIMEIRO LUGAR</span></div>
      </section>
      <section className="auth-panel">
        <div className="auth-panel-brand"><BrandMark compact /></div>
        <div className="auth-card">
          <div className="auth-heading"><span className="eyebrow">COMECE COM SEGURANÇA</span><h2>Criar a sua conta</h2><p>Registe o e-mail do contrato da NSIKU. Quem entra na equipa usa o link de convite do administrador.</p></div>
          <AuthForm mode="sign-up" />
          <p className="auth-legal">A conta pessoal é protegida. O escritório só é criado por quem tem um contrato activo, e a equipa entra por convite. Ao criar conta, aceita os <a href="/termos">termos de utilização</a> e a <a href="/privacidade">política de privacidade</a>.</p>
        </div>
        <footer className="auth-panel-footer"><span>© 2026 NSIKU</span><span>PLATAFORMA JURÍDICA SEGURA</span></footer>
      </section>
    </main>
  )
}
