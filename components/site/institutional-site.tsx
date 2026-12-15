import Link from 'next/link'
import { ArrowDown, ArrowRight, BriefcaseBusiness, CalendarDays, Check, FileText, Landmark, LockKeyhole, UsersRound } from 'lucide-react'
import { BrandMark } from '@/components/brand-mark'

const modules = [
  { icon: BriefcaseBusiness, title: 'Processos e clientes', text: 'Acompanhe assuntos, intervenientes, prazos e histórico num só espaço.' },
  { icon: FileText, title: 'Documentos jurídicos', text: 'Redija, organize e encaminhe documentos para revisão e aprovação.' },
  { icon: CalendarDays, title: 'Tarefas e agenda', text: 'Coordene responsabilidades, audiências e datas importantes da equipa.' },
  { icon: UsersRound, title: 'Equipa e permissões', text: 'Estruture departamentos e defina acessos segundo cada função.' },
  { icon: Landmark, title: 'Gestão financeira', text: 'Registe honorários, despesas e pagamentos associados ao trabalho jurídico.' },
  { icon: LockKeyhole, title: 'Portal do cliente', text: 'Partilhe actualizações e documentos autorizados com os seus clientes.' },
]

// Copy de marketing por plano — separado dos preços que vêm da BD
const planMarketing: Record<string, {
  badge: string
  highlighted: boolean
  features: string[]
  cta: string
}> = {
  essencial: {
    badge: 'ATÉ 3 UTILIZADORES',
    highlighted: false,
    features: [
      'Clientes e Processos (estados ativo, inativo e suspenso)',
      'Agenda jurídica e Calculadora de prazos (feriados de Angola)',
      'Documentos com referência do escritório e modelos padrão',
      'Arquivos por cliente com upload multi-formato (até 5 GB)',
      'Papel timbrado com logotipo, cabeçalho e rodapé',
    ],
    cta: 'Começar com Essencial',
  },
  profissional: {
    badge: 'MAIS POPULAR · ATÉ 15 UTILIZADORES',
    highlighted: true,
    features: [
      'Tudo incluído no plano Essencial',
      'Departamentos, cargos, papéis e permissões RBAC',
      'Gestão de Estágio (cédula, transição, avaliação e patrono)',
      'Timesheet de horas e faturação financeira integrada',
      'Protocolo de correspondência, Legislação e Chat interno',
    ],
    cta: 'Escolher Profissional',
  },
  corporativo: {
    badge: 'ATÉ 40 UTILIZADORES',
    highlighted: false,
    features: [
      'Tudo incluído no plano Profissional',
      'Portal do Cliente (partilha segura de documentos e mensagens)',
      'NSIKU Intelligence (assistente de análise jurídica com IA)',
      'Relatórios executivos de produtividade, cobrança e carteira',
      'Arquivos expandidos (50 GB) e suporte prioritário',
    ],
    cta: 'Escolher Sociedade',
  },
  enterprise: {
    badge: 'ENTERPRISE · SOB CONSULTA',
    highlighted: false,
    features: [
      'Utilizadores, departamentos e escritórios ilimitados',
      'Implantação dedicada, SLA garantido e migração de dados',
      'Integrações à medida e armazenamento dedicado',
      'Formação da equipa e gestor de conta dedicado',
    ],
    cta: 'Solicitar proposta',
  },
}

function formatKz(value: number | null) {
  if (!value) return 'Sob consulta'
  return new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(value) + ' Kz'
}

type DbPlan = {
  id: string
  name: string
  monthlyPriceKz: number | null
  annualPriceKz: number | null
  userLimit: number | null
  description: string
  includedModules: unknown
  isActive: boolean
}

export function InstitutionalSite({ plans = [] }: { plans?: DbPlan[] }) {
  return (
    <main className="institutional-site">
      <header className="site-header">
        <Link href="/" aria-label="NSIKU — início"><BrandMark compact /></Link>
        <nav aria-label="Navegação principal" className="site-nav">
          <a href="#plataforma">Plataforma</a><a href="#planos">Planos</a><a href="#principios">Segurança</a><a href="#contacto">Contacto</a>
        </nav>

      </header>

      <section className="site-hero">
        <div className="site-hero-copy">
          <span className="site-kicker"><i /> TECNOLOGIA JURÍDICA PARA ANGOLA</span>
          <h1>Mais clareza na gestão.<br /><em>Mais tempo para a advocacia.</em></h1>
          <p>Uma plataforma para organizar o trabalho do escritório — dos processos e documentos à equipa, agenda e gestão financeira.</p>
          <div className="site-hero-actions"><a className="site-button site-button--gold" href="#plataforma">Conhecer a NSIKU <ArrowDown aria-hidden="true" /></a><a className="site-text-link" href="#planos">Ver planos <ArrowDown aria-hidden="true" /></a></div>
          <div className="site-hero-note"><span className="site-note-mark"><Check aria-hidden="true" /></span><span>Concebida para a realidade dos escritórios de advocacia angolanos.</span></div>
        </div>
        <div className="site-hero-art" aria-label="Visão ilustrativa do espaço de trabalho NSIKU" role="img">
          <div className="site-orbit site-orbit--outer" /><div className="site-orbit site-orbit--inner" />
          <div className="site-art-seal"><Landmark aria-hidden="true" /><span>NSIKU</span><small>GESTÃO JURÍDICA</small></div>
          <div className="site-art-card site-art-card--top"><span className="site-art-dot" /><span>ESPAÇO DE TRABALHO</span><strong>Uma visão. Toda a equipa.</strong></div>
          <div className="site-art-card site-art-card--bottom"><span className="site-art-number">06</span><span><small>MÓDULOS INTEGRADOS</small><strong>Do processo ao cliente</strong></span><ArrowRight aria-hidden="true" /></div>
          <span className="site-art-caption">LEGAL INTELLIGENCE &amp; MANAGEMENT · LUANDA</span>
        </div>
      </section>

      <div className="site-trust-strip"><span>O ESCRITÓRIO, COM MAIS CONTEXTO</span><span className="site-trust-divider" /><span>PROCESSOS</span><span>DOCUMENTOS</span><span>EQUIPA</span><span>CLIENTES</span></div>

      <section className="site-platform section-container" id="plataforma">
        <div className="site-section-heading"><div><span className="site-kicker">UMA PLATAFORMA, MÚLTIPLAS ÁREAS</span><h2>O trabalho jurídico<br /><em>liga-se num só lugar.</em></h2></div><p>Menos informação dispersa. Mais visibilidade sobre o que acontece, quem acompanha e o que precisa de atenção.</p></div>
        <div className="site-module-grid">{modules.map(({ icon: Icon, title, text }, index) => <article className="site-module-card" key={title}><span className="site-module-index">0{index + 1}</span><Icon aria-hidden="true" /><h3>{title}</h3><p>{text}</p></article>)}</div>
      </section>

      <section className="site-platform section-container" id="planos">
        <div className="site-section-heading">
          <div>
            <span className="site-kicker">PLANOS DE SUBSCRIÇÃO</span>
            <h2>Escolha o plano certo<br /><em>para a dimensão do seu escritório.</em></h2>
          </div>
          <p>Três planos estruturados para escritórios reais em Angola, além de uma opção sob consulta para operações de grande escala.</p>
        </div>
        <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
          {plans.map((plan) => {
            const mkt = planMarketing[plan.id] ?? {
              badge: plan.userLimit ? `ATÉ ${plan.userLimit} UTILIZADORES` : 'ENTERPRISE',
              highlighted: false,
              features: [],
              cta: `Escolher ${plan.name}`,
            }
            const isEnterprise = !plan.monthlyPriceKz
            return (
              <article
                key={plan.id}
                className="site-module-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  border: mkt.highlighted ? '2px solid #b58938' : undefined,
                }}
              >
                <div>
                  <span className="site-module-index">{mkt.badge}</span>
                  <h3>{plan.name}</h3>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, margin: '0.5rem 0' }}>
                    {formatKz(plan.monthlyPriceKz)}
                    {!isEnterprise && <small style={{ fontSize: '0.85rem', fontWeight: 400 }}>/mês</small>}
                  </div>
                  <p style={{ marginBottom: '0.85rem' }}>{plan.description}</p>
                  <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 1rem 0', display: 'grid', gap: '0.4rem', fontSize: '0.86rem' }}>
                    {mkt.features.map((feat) => (
                      <li key={feat} style={{ display: 'flex', gap: '0.4rem', alignItems: 'flex-start' }}>
                        <Check size={14} style={{ flexShrink: 0, marginTop: '0.2rem' }} aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <a
                  className={`site-button ${mkt.highlighted ? 'site-button--gold' : 'site-button--dark'}`}
                  href={!isEnterprise ? `/contratar/${plan.id}` : '#contacto'}
                >
                  {mkt.cta} <ArrowRight aria-hidden="true" />
                </a>
              </article>
            )
          })}
        </div>
      </section>

      <section className="site-principles" id="principios"><div className="site-principles-inner"><div><span className="site-kicker">CONFIANÇA, DESDE A ESTRUTURA</span><h2>O contexto certo.<br /><em>O acesso adequado.</em></h2><p>Uma organização por escritório, com permissões definidas por função e área de trabalho. A informação confidencial deve permanecer sob controlo de quem tem autorização para a consultar.</p><a className="site-text-link site-text-link--light" href="#planos">Conhecer os planos <ArrowRight aria-hidden="true" /></a></div><div className="site-principle-list"><article><span>01</span><div><strong>Separação por escritório</strong><p>Os dados de cada escritório são organizados no seu próprio espaço.</p></div></article><article><span>02</span><div><strong>Acessos por função</strong><p>Permissões granulares para alinhar o acesso às responsabilidades da equipa.</p></div></article><article><span>03</span><div><strong>Revisão e responsabilidade</strong><p>Fluxos de aprovação ajudam a manter o controlo sobre documentos e tarefas.</p></div></article></div></div></section>

      <section className="site-materials section-container" id="contacto"><div className="site-materials-copy"><span className="site-kicker">MATERIAIS PARA A SUA EQUIPA</span><h2>Apresente a NSIKU<br /><em>à sua maneira.</em></h2><p>Explore os materiais comerciais, personalize a mensagem para o seu escritório e exporte uma versão pronta a partilhar.</p><Link className="site-button site-button--dark" href="/materiais-comerciais">Abrir kit comercial <ArrowRight aria-hidden="true" /></Link></div><div className="site-material-preview"><div className="site-doc-top"><BrandMark compact /><span>APRESENTAÇÃO · 2026</span></div><div className="site-doc-rule" /><span className="site-doc-label">GESTÃO JURÍDICA, COM MAIS CLAREZA</span><strong>NSIKU</strong><p>Uma plataforma. Múltiplas áreas.<br />Uma advocacia mais eficiente.</p><div className="site-doc-bottom"><span>LUANDA, ANGOLA</span><span>01 / 03</span></div></div></section>

      <footer className="site-footer"><Link href="/" aria-label="NSIKU — início"><BrandMark compact /></Link><span>Uma plataforma. Múltiplas áreas. Uma advocacia mais eficiente.</span><nav className="site-footer-links" aria-label="Legal"><Link href="/termos">Termos de Utilização</Link><Link href="/privacidade">Política de Privacidade</Link></nav><small>© {new Date().getFullYear()} NSIKU · LEGAL INTELLIGENCE &amp; MANAGEMENT</small></footer>
    </main>
  )
}
