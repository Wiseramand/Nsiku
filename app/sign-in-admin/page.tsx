import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { BrandMark } from '@/components/brand-mark'
import { AdminAuthForm } from '@/components/auth/admin-auth-form'
import { auth } from '@/lib/auth'
import { hasPlatformAdminAccess } from '@/lib/platform-admin'

export const metadata = { title: 'Iniciar sessão — Administrador | NSIKU' }

export default async function SignInAdminPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  
  // Se já tem sessão ativa
  if (session?.user) {
    // Verifica se é admin da plataforma
    const isAdmin = await hasPlatformAdminAccess(session.user.id)
    if (isAdmin) {
      redirect('/platform-admin')
    } else {
      // Admin de empresa tenta aceder a /sign-in-admin → logout e volta para aqui
      // Para evitar loop, redireciona para workspace
      redirect('/workspace')
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-story" aria-label="Sobre a NSIKU">
        <div className="auth-story-top"><BrandMark /></div>
        <div className="story-copy">
          <span className="eyebrow"><span className="eyebrow-line" /> ADMINISTRAÇÃO DA PLATAFORMA</span>
          <h1>Acesso <br /><span>restrito.</span></h1>
          <p>Autenticação necessária para acessar o painel de administração.</p>
        </div>
        <div className="story-footer"><span>ANGOLA · DESDE 2026</span><span>CONFIDENCIALIDADE EM PRIMEIRO LUGAR</span></div>
      </section>
      <section className="auth-panel">
        <div className="auth-panel-brand"><BrandMark compact /></div>
        <div className="auth-card">
          <div className="auth-heading"><span className="eyebrow">ADMINISTRAÇÃO</span><h2>Iniciar sessão</h2><p>Acesso exclusivo para administradores da plataforma.</p></div>
          <AdminAuthForm />
          <p className="auth-legal">Ao continuar, confirma que leu a <a href="/privacidade">política de privacidade</a> e os <a href="/termos">termos de utilização</a> do serviço.</p>
        </div>
        <footer className="auth-panel-footer"><span>© 2026 NSIKU</span><span>PLATAFORMA JURÍDICA SEGURA</span></footer>
      </section>
    </main>
  )
}
