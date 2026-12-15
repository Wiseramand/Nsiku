import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { ShieldCheck } from 'lucide-react'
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
    <main className="auth-layout auth-layout--admin">
      <section className="auth-story" aria-label="Administração da plataforma NSIKU">
        <div className="auth-story-top"><BrandMark /><span className="admin-access-badge"><ShieldCheck size={12} aria-hidden="true" /> ACESSO RESTRITO · EQUIPA NSIKU</span></div>
        <div className="story-copy">
          <span className="eyebrow"><span className="eyebrow-line" /> PAINEL DE ADMINISTRAÇÃO</span>
          <h1>Área <br /><span>interna.</span></h1>
          <p>Reservado à administração da plataforma NSIKU — gestão de escritórios, subscrições e pagamentos. Advogados e equipas de escritórios usam o acesso normal.</p>
        </div>
        <div className="story-footer"><span>NSIKU · PAINEL INTERNO</span><span>NÃO É A SUA ÁREA? <a href="/sign-in">ENTRAR COMO ESCRITÓRIO</a></span></div>
      </section>
      <section className="auth-panel">
        <div className="auth-panel-brand"><BrandMark compact /></div>
        <div className="auth-card">
          <div className="auth-heading"><span className="eyebrow">ADMINISTRAÇÃO</span><h2>Iniciar sessão</h2><p>Acesso exclusivo para administradores da plataforma. As tentativas ficam registadas.</p></div>
          <AdminAuthForm />
          <p className="auth-legal">Ao continuar, confirma que leu a <a href="/privacidade">política de privacidade</a> e os <a href="/termos">termos de utilização</a> do serviço.</p>
        </div>
        <footer className="auth-panel-footer"><span>© 2026 NSIKU</span><span>PAINEL INTERNO · ACESSO AUDITADO</span></footer>
      </section>
    </main>
  )
}
