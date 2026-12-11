'use client'

import { useMemo, useState } from 'react'
import { BookOpen, Check, Copy, ExternalLink, Plus, Scale, Search, Trash2 } from 'lucide-react'
import { createLegislationItem, deleteLegislationItem } from '@/app/workspace/legislation/actions'
import type { LegislationEntry } from '@/lib/legislation-catalog'

export type LegislationDisplayItem = LegislationEntry & {
  sourceUrl?: string | null
}

export function LegislationSearch({
  items,
  canCreate,
  canManage,
  result,
}: {
  items: LegislationDisplayItem[]
  canCreate: boolean
  canManage: boolean
  result?: string
}) {
  const [query, setQuery] = useState('')
  const [area, setArea] = useState('Todas as áreas')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const areas = useMemo(
    () => ['Todas as áreas', ...new Set(items.map((item) => item.areaOfLaw))],
    [items],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt-AO')
    return items.filter((item) => {
      const matchesArea = area === 'Todas as áreas' || item.areaOfLaw === area
      if (!matchesArea) return false
      if (!q) return true
      return `${item.diplomaCode} ${item.title} ${item.areaOfLaw} ${item.summary} ${item.articlesText}`
        .toLocaleLowerCase('pt-AO')
        .includes(q)
    })
  }, [items, query, area])

  async function copyCitation(item: LegislationDisplayItem) {
    const citation = `${item.diplomaCode} — ${item.title}\n${item.articlesText || item.summary}`
    try {
      await navigator.clipboard.writeText(citation)
      setCopiedId(item.id)
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000)
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="legal-page">
      <section className="documents-intro">
        <div>
          <span className="management-card-kicker">BIBLIOTECA JURÍDICA · PESQUISA DE LEGISLAÇÃO</span>
          <h1>Legislação e diplomas de referência.</h1>
          <p>Pesquise códigos, leis angolanas, artigos-chave e registe diplomas específicos utilizados pelo escritório.</p>
        </div>
        <div className="documents-intro-mark" aria-hidden="true"><Scale /></div>
      </section>

      {result === 'created' && <p className="management-result" role="status">Diploma adicionado à biblioteca de legislação do escritório.</p>}
      {result === 'deleted' && <p className="management-result" role="status">Diploma removido da biblioteca do escritório.</p>}
      {result === 'invalid' && <p className="management-result management-result--error" role="status">Verifique os campos obrigatórios do diploma.</p>}
      {result === 'error' && <p className="management-result management-result--error" role="status">Não foi possível guardar o diploma.</p>}

      <section className="management-card" aria-labelledby="legislation-search-heading">
        <div className="management-card-heading">
          <div>
            <span className="management-card-kicker">CONSULTA RÁPIDA</span>
            <h2 id="legislation-search-heading">Pesquisar diplomas e artigos</h2>
          </div>
          <span className="management-count">{String(filtered.length).padStart(2, '0')}</span>
        </div>

        <div className="documents-library-tools" style={{ marginBottom: '1rem' }}>
          <label className="documents-search">
            <Search aria-hidden="true" />
            <span className="sr-only">Pesquisar legislação</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pesquisar por lei, artigo, tema ou número de diploma (ex.: Lei 12/23, Art. 405, estágio)..."
            />
          </label>
          <select className="management-input documents-folder-filter" value={area} onChange={(e) => setArea(e.target.value)}>
            {areas.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>

        <div className="management-record-list">
          {filtered.length === 0 ? (
            <p className="management-empty">Nenhum diploma encontrado para os critérios de pesquisa.</p>
          ) : (
            filtered.map((item) => (
              <article key={item.id} className="management-record">
                <div className="management-record-top">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                    <span className="management-status">{item.diplomaCode}</span>
                    <strong>{item.title}</strong>
                  </div>
                  <span className="management-status">{item.areaOfLaw.toUpperCase()}</span>
                </div>
                {item.summary && <p style={{ marginTop: '0.45rem', fontSize: '0.88rem', color: 'var(--text-muted, #475569)' }}>{item.summary}</p>}
                {item.articlesText && (
                  <div style={{ marginTop: '0.55rem', padding: '0.65rem 0.8rem', borderRadius: '0.5rem', background: 'var(--surface-muted, #f8fafc)', fontSize: '0.84rem', lineHeight: 1.5 }}>
                    <strong><BookOpen size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '0.35rem' }} />Artigos / Referências:</strong> {item.articlesText}
                  </div>
                )}
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.7rem', alignItems: 'center' }}>
                  <button type="button" className="button-secondary" onClick={() => copyCitation(item)}>
                    {copiedId === item.id ? <><Check size={14} aria-hidden="true" /> Citação copiada</> : <><Copy size={14} aria-hidden="true" /> Copiar citação</>}
                  </button>
                  {item.sourceUrl && (
                    <a className="button-secondary" href={item.sourceUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink size={14} aria-hidden="true" /> Abrir fonte oficial
                    </a>
                  )}
                  {item.isCustom && canManage && (
                    <form action={deleteLegislationItem}>
                      <input type="hidden" name="itemId" value={item.id} />
                      <button type="submit" className="button-secondary">
                        <Trash2 size={14} aria-hidden="true" /> Remover
                      </button>
                    </form>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </section>

      {canCreate && (
        <section className="management-card" style={{ marginTop: '1.5rem' }} aria-labelledby="legislation-create-heading">
          <div className="management-card-heading">
            <div>
              <span className="management-card-kicker">ACERVO DO ESCRITÓRIO</span>
              <h2 id="legislation-create-heading">Adicionar diploma ou nota legislativa</h2>
            </div>
            <span className="legal-heading-icon"><Plus aria-hidden="true" /></span>
          </div>
          <p className="management-intro">Registe decretos, despachos, convenções ou artigos frequentemente citados pelo seu escritório.</p>
          <form action={createLegislationItem} className="management-form">
            <div className="legal-form-grid">
              <label className="management-label">Código / Número do diploma<input className="management-input" name="diplomaCode" required minLength={2} maxLength={80} placeholder="Ex.: Decreto Presidencial n.º 123/25" /></label>
              <label className="management-label">Área jurídica<select className="management-input" name="areaOfLaw" defaultValue="Civil"><option value="Constitucional">Constitucional</option><option value="Civil">Civil</option><option value="Processual Civil">Processual Civil</option><option value="Trabalho">Trabalho</option><option value="Comercial">Comercial</option><option value="Penal">Penal</option><option value="Fiscal">Fiscal</option><option value="Administrativo">Administrativo</option><option value="Advocacia">Advocacia</option><option value="Geral">Geral</option></select></label>
            </div>
            <label className="management-label">Título do diploma<input className="management-input" name="title" required minLength={3} maxLength={200} placeholder="Ex.: Regulamento sobre..." /></label>
            <label className="management-label">Resumo <span className="optional-label">OPCIONAL</span><input className="management-input" name="summary" maxLength={1000} placeholder="Objetivo e âmbito de aplicação..." /></label>
            <label className="management-label">Artigos principais e notas<textarea className="management-input management-textarea" name="articlesText" rows={4} maxLength={6000} placeholder="Ex.: Art. 10.º (Prazo...); Art. 24.º (Competência...)" /></label>
            <label className="management-label">Link para Diário da República / Fonte oficial <span className="optional-label">OPCIONAL</span><input className="management-input" type="url" name="sourceUrl" maxLength={400} placeholder="https://..." /></label>
            <button className="button-primary management-submit" type="submit"><Plus size={15} aria-hidden="true" /> Guardar na biblioteca</button>
          </form>
        </section>
      )}
    </div>
  )
}
