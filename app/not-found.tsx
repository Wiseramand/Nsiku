import { BrandMark } from '@/components/brand-mark'

export const metadata = { title: 'Página não encontrada | NSIKU' }

export default function NotFound() {
  return (
    <main className="onboarding-page">
      <div className="onboarding-top">
        <span>NSIKU <span className="gold-dot">/</span> ESPAÇO SEGURO</span>
        <span className="secure-label">AMBIENTE PROTEGIDO</span>
      </div>
      <section className="onboarding-card">
        <BrandMark compact />
        <span className="eyebrow">ERRO 404</span>
        <h1>Esta página não está disponível.</h1>
        <p>
          O endereço pode estar incorreto, ou a sua conta não tem acesso a esta área.
          Se acredita que deveria ter acesso, fale com o administrador do seu escritório.
        </p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 24 }}>
          <a className="button-primary" href="/workspace">Voltar ao meu espaço</a>
          <a className="button-secondary" href="/">Página inicial</a>
        </div>
      </section>
    </main>
  )
}