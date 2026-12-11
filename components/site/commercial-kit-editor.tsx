'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Download, FileText, Printer } from 'lucide-react'
import { BrandMark } from '@/components/brand-mark'

type MaterialKind = 'overview' | 'proposal' | 'pricing'

const materials: Record<MaterialKind, { label: string; title: string; intro: string; sections: string[] }> = {
  overview: {
    label: 'Apresentação institucional',
    title: 'NSIKU — Legal Intelligence & Management',
    intro: 'Uma plataforma. Múltiplas áreas. Uma advocacia mais eficiente.',
    sections: ['A NSIKU é uma plataforma de gestão jurídica concebida para apoiar o trabalho diário dos escritórios de advocacia em Angola.', 'Organize processos e clientes, documentos, tarefas, agenda, equipa e gestão financeira num espaço de trabalho integrado.', 'A plataforma combina organização por escritório, permissões ajustáveis por função e fluxos de revisão para ajudar a equipa a trabalhar com mais contexto.'],
  },
  proposal: {
    label: 'Proposta comercial',
    title: 'Proposta de utilização da NSIKU',
    intro: 'Uma proposta de colaboração para modernizar a gestão do seu escritório.',
    sections: ['À atenção de: [NOME DO ESCRITÓRIO]', 'Apresentamos a NSIKU, uma plataforma integrada para acompanhar processos, organizar documentos, coordenar equipas e manter a relação com os clientes num espaço digital estruturado.', 'Próximos passos: uma demonstração orientada às necessidades do escritório, definição do plano adequado e preparação do onboarding da equipa.'],
  },
  pricing: {
    label: 'Resumo de planos',
    title: 'Planos NSIKU',
    intro: 'Uma estrutura flexível, ajustada ao ritmo e à dimensão do seu escritório.',
    sections: ['Cada plano pode combinar módulos, limites de utilizadores, armazenamento e capacidade de utilização de ferramentas inteligentes.', 'Os preços e a disponibilidade são definidos no catálogo comercial vigente da NSIKU. Consulte a equipa para receber uma proposta actualizada para o seu escritório.', 'A implementação começa com a configuração do espaço de trabalho e o onboarding orientado da equipa.'],
  },
}

export function CommercialKitEditor() {
  const [kind, setKind] = useState<MaterialKind>('overview')
  const [title, setTitle] = useState(materials.overview.title)
  const [intro, setIntro] = useState(materials.overview.intro)
  const [sections, setSections] = useState(materials.overview.sections)
  const [organization, setOrganization] = useState('')

  const selectMaterial = (value: MaterialKind) => {
    setKind(value)
    setTitle(materials[value].title)
    setIntro(materials[value].intro)
    setSections(materials[value].sections)
  }

  const safeTitle = useMemo(() => title.trim() || 'NSIKU', [title])
  const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[character] ?? character)

  const downloadDocument = () => {
    const html = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>${escapeHtml(safeTitle)}</title><style>body{font:16px/1.75 Georgia,serif;color:#24231e;max-width:760px;margin:72px auto;padding:0 36px}header{border-bottom:1px solid #c8a96a;padding-bottom:22px;margin-bottom:56px;color:#987944;letter-spacing:.14em;font:12px Arial,sans-serif}h1{font:40px/1.15 Georgia,serif;color:#171713}h2{font:italic 22px Georgia,serif;color:#987944;font-weight:400}p{margin:24px 0}.signature{margin-top:72px;border-top:1px solid #d8d2c5;padding-top:18px}footer{margin-top:68px;color:#77756f;font:10px Arial,sans-serif;letter-spacing:.1em}@media print{body{margin:30mm auto;padding:0}}</style></head><body><header>NSIKU · LEGAL INTELLIGENCE &amp; MANAGEMENT</header><h1>${escapeHtml(safeTitle)}</h1><h2>${escapeHtml(intro)}</h2>${organization ? `<p><strong>Preparado para:</strong> ${escapeHtml(organization)}</p>` : ''}${sections.map((section) => `<p>${escapeHtml(section).replace(/\n/g, '<br>')}</p>`).join('')}<div class="signature">${organization ? escapeHtml(organization) : 'Nome do escritório'}<br>Luanda, Angola</div><footer>UMA PLATAFORMA. MÚLTIPLAS ÁREAS. UMA ADVOCACIA MAIS EFICIENTE.</footer></body></html>`
    const file = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(file)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${kind}-nsiku.html`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="commercial-kit">
      <header className="kit-header"><Link href="/" aria-label="Voltar ao website NSIKU"><BrandMark compact /></Link><Link className="kit-back" href="/"><ArrowLeft aria-hidden="true" /> Voltar ao website</Link></header>
      <div className="kit-layout">
        <section className="kit-editor" aria-labelledby="kit-title">
          <span className="site-kicker">KIT COMERCIAL NSIKU</span><h1 id="kit-title">Materiais para partilhar.</h1><p className="kit-intro">Escolha um documento e personalize o conteúdo para o seu escritório. A exportação gera um ficheiro HTML compatível com Word, pronto para editar e partilhar.</p>
          <label className="kit-field">Tipo de documento<select value={kind} onChange={(event) => selectMaterial(event.target.value as MaterialKind)}>{Object.entries(materials).map(([value, material]) => <option key={value} value={value}>{material.label}</option>)}</select></label>
          <label className="kit-field">Nome do escritório<input value={organization} onChange={(event) => setOrganization(event.target.value)} placeholder="Ex.: Sociedade de Advogados, Lda." maxLength={120} /></label>
          <label className="kit-field">Título do documento<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} /></label>
          <label className="kit-field">Subtítulo<textarea value={intro} onChange={(event) => setIntro(event.target.value)} rows={2} maxLength={400} /></label>
          <div className="kit-blocks"><span className="kit-label">CONTEÚDO</span>{sections.map((section, index) => <label className="kit-field" key={`${kind}-${index}`}><span>Parágrafo {index + 1}</span><textarea value={section} onChange={(event) => setSections((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} rows={4} maxLength={1000} /></label>)}</div>
          <div className="kit-actions"><button className="site-button site-button--dark" onClick={downloadDocument} type="button"><Download aria-hidden="true" /> Exportar para Word</button><button className="kit-print" onClick={() => window.print()} type="button"><Printer aria-hidden="true" /> Imprimir / PDF</button></div>
          <p className="kit-note"><FileText aria-hidden="true" /> As alterações ficam neste separador até o fechar. Exporte o ficheiro para manter e continuar a editar o documento.</p>
        </section>
        <aside className="kit-preview-wrap" aria-label="Pré-visualização do documento"><div className="kit-preview-label">PRÉ-VISUALIZAÇÃO · {materials[kind].label.toUpperCase()}</div><article className="kit-paper"><div className="kit-paper-brand"><BrandMark compact /><span>LUANDA · ANGOLA</span></div><div className="kit-paper-rule"/><h2>{title || 'Título do documento'}</h2><h3>{intro || 'Subtítulo do documento'}</h3>{organization && <p className="kit-paper-recipient"><strong>Preparado para:</strong> {organization}</p>}{sections.map((section, index) => <p key={`${kind}-preview-${index}`}>{section}</p>)}<div className="kit-paper-signature">{organization || 'Nome do escritório'}<br/>Luanda, Angola</div><footer>UMA PLATAFORMA. MÚLTIPLAS ÁREAS. UMA ADVOCACIA MAIS EFICIENTE.</footer></article></aside>
      </div>
    </main>
  )
}
