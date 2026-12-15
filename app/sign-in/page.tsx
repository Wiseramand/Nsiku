import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { BrandMark } from '@/components/brand-mark'
import { AuthForm } from '@/components/auth/auth-form'
import { auth } from '@/lib/auth'

export const metadata = { title: 'Iniciar sessão | NSIKU' }

const inviteNext = /^\/convite\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  const { next } = await searchParams
  const redirectTo = next && inviteNext.test(next) ? next : undefined
  if (session?.user) redirect(redirectTo ?? '/workspace')

  return (
    <main className="auth-layout">
      <section className="auth-story" aria-label="Sobre a NSIKU">
        <div className="auth-story-top"><BrandMark /></div>
        <div className="story-copy">
          <span className="eyebrow"><span className="eyebrow-line" /> TECNOLOGIA JURÍDICA, COM PROPÓSITO</span>
          <h1>Mais clareza.<br /><span>Mais advocacia.</span></h1>
          <p>Uma plataforma segura para organizar o trabalho jurídico e dar espaço ao que realmente importa.</p>
        </div>
        <div className="story-footer"><span>ANGOLA · DESDE 2026</span><span>CONFIDENCIALIDADE EM PRIMEIRO LUGAR</span></div>
      </section>
      <section className="auth-panel">
        <div className="auth-panel-brand"><BrandMark compact /></div>
        <div className="auth-card">
          <div className="auth-heading"><span className="eyebrow">ÁREA RESERVADA</span><h2>Bem-vindo de volta</h2><p>Aceda ao espaço de trabalho do seu escritório.</p></div>
          <AuthForm mode="sign-in" redirectTo={redirectTo} />
          <p className="auth-legal">Ao continuar, confirma que leu a <a href="/privacidade">política de privacidade</a> e os <a href="/termos">termos de utilização</a> do serviço.</p>
        </div>
        <footer className="auth-panel-footer"><span>© 2026 NSIKU</span><span>PLATAFORMA JURÍDICA SEGURA</span></footer>
      </section>
    </main>
  )
}
