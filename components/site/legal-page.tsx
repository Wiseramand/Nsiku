import Link from 'next/link'
import { BrandMark } from '@/components/brand-mark'

export function LegalPage({ title, kicker, updated, children }: { title: string; kicker: string; updated: string; children: React.ReactNode }) {
  return (
    <main className="institutional-site">
      <header className="site-header">
        <Link href="/" aria-label="NSIKU — início"><BrandMark compact /></Link>
        <nav aria-label="Navegação principal" className="site-nav">
          <Link href="/#planos">Planos</Link>
          <Link href="/termos">Termos</Link>
          <Link href="/privacidade">Privacidade</Link>
          <Link href="/sign-in">Entrar</Link>
        </nav>
      </header>
      <article className="legal-document">
        <span className="site-kicker"><i /> {kicker}</span>
        <h1>{title}</h1>
        <p className="legal-updated">Última actualização: {updated}</p>
        {children}
      </article>
      <footer className="site-footer">
        <Link href="/" aria-label="NSIKU — início"><BrandMark compact /></Link>
        <span>Uma plataforma. Múltiplas áreas. Uma advocacia mais eficiente.</span>
        <small>© {new Date().getFullYear()} NSIKU · LEGAL INTELLIGENCE &amp; MANAGEMENT</small>
      </footer>
    </main>
  )
}