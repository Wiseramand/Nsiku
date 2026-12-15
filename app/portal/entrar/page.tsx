import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { AuthForm } from '@/components/auth/auth-form'

export const metadata = { title: 'Entrar no portal do cliente | NSIKU' }

const nextAllowed = /^\/portal(?:\/convite\/[0-9a-f-]{36})?$/i

export default async function PortalSignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  const { next } = await searchParams
  const redirectTo = next && nextAllowed.test(next) ? next : '/portal'
  if (session?.user) redirect(redirectTo)

  return (
    <main className="portal-auth-page">
      <header className="client-portal-topbar">
        <a className="client-portal-brand" href="/portal/entrar"><span className="client-portal-mark" aria-hidden="true">NS</span><span>NSIKU<small>PORTAL DO CLIENTE</small></span></a>
        <div className="client-portal-user"><span>ESPAÇO SEGURO</span><span>Acompanhamento do seu processo</span></div>
      </header>
      <div className="portal-auth-body">
        <section className="portal-auth-card">
          <span className="eyebrow">PORTAL DO CLIENTE</span>
          <h1>Bem-vindo de volta.</h1>
          <p>Veja os seus processos, documentos partilhados e mensagens do seu escritório — num espaço simples e protegido.</p>
          <AuthForm mode="sign-in" redirectTo={redirectTo} clientPortal />
        </section>
        <p className="portal-auth-help">
          Primeira vez aqui? Abra o <strong>link de acesso</strong> que o seu escritório lhe enviou por WhatsApp ou e-mail.
          Só precisa de escolher uma palavra-passe — mais nada.
        </p>
      </div>
      <footer className="client-portal-footer portal-auth-footer"><span>NSIKU · INFORMAÇÃO PROTEGIDA</span><span>Este portal apresenta apenas informação autorizada pelo seu escritório.</span></footer>
    </main>
  )
}