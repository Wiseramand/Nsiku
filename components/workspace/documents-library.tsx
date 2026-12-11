'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, BookTemplate, FileText, FolderOpen, LockKeyhole, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react'
import { createDocument, createDocumentTemplate, deleteDocumentTemplate } from '@/app/workspace/documents/actions'

type DocumentRecord = {
  id: string
  officeReference: string | null
  title: string
  folderName: string
  isPrivate: boolean
  status: string
  updatedAt: Date
  clientName: string | null
  caseReference: string | null
  caseTitle: string | null
}

type TemplateOption = {
  id: string
  title: string
  category: string
  description: string
  isBuiltIn: boolean
}

type Option = { id: string; label: string }
const dateLabel = (date: Date) => new Intl.DateTimeFormat('pt-AO', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
const statusLabels: Record<string, string> = { draft: 'RASCUNHO', in_review: 'EM REVISÃO', approved: 'APROVADO' }

export function DocumentsLibrary({
  documents,
  clients,
  cases,
  templates = [],
  canCreate,
  canManage = false,
  result,
}: {
  documents: DocumentRecord[]
  clients: Option[]
  cases: Option[]
  templates?: TemplateOption[]
  canCreate: boolean
  canManage?: boolean
  result?: string
}) {
  const [query, setQuery] = useState('')
  const [folder, setFolder] = useState('Todas as pastas')
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [docTitle, setDocTitle] = useState('Nova minuta jurídica')

  const folders = useMemo(() => ['Todas as pastas', ...new Set(documents.map((document) => document.folderName))], [documents])
  const filtered = documents.filter((document) => {
    const matchesQuery = `${document.officeReference ?? ''} ${document.title} ${document.clientName ?? ''} ${document.caseReference ?? ''}`.toLocaleLowerCase('pt-AO').includes(query.toLocaleLowerCase('pt-AO'))
    return matchesQuery && (folder === 'Todas as pastas' || document.folderName === folder)
  })

  return <div className="documents-page">
    <section className="documents-intro">
      <div><span className="management-card-kicker">NSIKU DOCUMENTOS · ESPAÇO SEGURO</span><h1>Redija com rigor. Guarde com confiança.</h1><p>Minutas, modelos do escritório, contratos e peças jurídicas com referência única do escritório e versões registadas.</p></div>
      <div className="documents-intro-mark" aria-hidden="true"><FileText /></div>
    </section>
    <div className="documents-security-note"><ShieldCheck aria-hidden="true" /><span><strong>Referência automática &amp; isolamento por escritório</strong><small>Todos os documentos recebem uma referência específica do escritório (ex.: NSK-DOC-2026-0001).</small></span></div>
    {result === 'save-error' && <p className="management-result management-result--error" role="status">Não foi possível concluir a operação. Confirme os dados associados e tente novamente.</p>}
    {result === 'invalid' && <p className="management-result management-result--error" role="status">Verifique os campos obrigatórios e tente novamente.</p>}
    {result === 'template-created' && <p className="management-result" role="status">Modelo de documento guardado na biblioteca do escritório.</p>}
    {result === 'template-deleted' && <p className="management-result" role="status">Modelo personalizado removido do escritório.</p>}
    <div className="documents-workspace-grid">
      {canCreate && <section className="management-card documents-create-card" aria-labelledby="documents-create-title">
        <div className="management-card-heading"><div><span className="management-card-kicker">NOVO DOCUMENTO</span><h2 id="documents-create-title">Começar uma minuta</h2></div><span className="legal-heading-icon"><Plus aria-hidden="true" /></span></div>
        <p className="management-intro">Escolha um modelo do escritório (opcional), título e contexto. A referência oficial é gerada automaticamente.</p>
        <form action={createDocument} className="management-form">
          <label className="management-label">
            Modelo do escritório <span className="optional-label">OPCIONAL</span>
            <select
              className="management-input"
              name="templateId"
              value={selectedTemplateId}
              onChange={(event) => {
                const val = event.target.value
                setSelectedTemplateId(val)
                const tpl = templates.find((t) => t.id === val)
                if (tpl) setDocTitle(tpl.title)
              }}
            >
              <option value="">Documento em branco</option>
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.category} · {tpl.title}{tpl.isBuiltIn ? ' (Padrão)' : ' (Escritório)'}
                </option>
              ))}
            </select>
          </label>
          <label className="management-label">Título<input className="management-input" name="title" minLength={2} maxLength={180} required value={docTitle} onChange={(e) => setDocTitle(e.target.value)} /></label>
          <div className="documents-form-grid">
            <label className="management-label">Pasta<input className="management-input" name="folderName" maxLength={80} defaultValue="Geral" /></label>
            <label className="management-label">Cliente<select className="management-input" name="clientId" defaultValue=""><option value="">Sem cliente associado</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.label}</option>)}</select></label>
          </div>
          <label className="management-label">Processo <span className="optional-label">APENAS PROCESSOS AUTORIZADOS</span><select className="management-input" name="caseId" defaultValue=""><option value="">Sem processo associado</option>{cases.map((legalCase) => <option key={legalCase.id} value={legalCase.id}>{legalCase.label}</option>)}</select></label>
          <label className="documents-private-toggle"><input type="checkbox" name="isPrivate" /><span><strong>Documento privado</strong><small>Visível apenas para si e para perfis com gestão documental.</small></span><LockKeyhole aria-hidden="true" /></label>
          <button className="button-primary management-submit" type="submit"><FileText aria-hidden="true" /> Criar e abrir editor</button>
        </form>
      </section>}
      <section className="documents-library-card" aria-labelledby="documents-library-title">
        <header className="documents-library-header"><div><span className="management-card-kicker">ARQUIVO JURÍDICO</span><h2 id="documents-library-title">Documentos recentes</h2><p>{documents.length} {documents.length === 1 ? 'documento' : 'documentos'} disponíveis no seu espaço</p></div><span className="documents-library-count">{String(documents.length).padStart(2, '0')}</span></header>
        <div className="documents-library-tools">
          <label className="documents-search"><Search aria-hidden="true" /><span className="sr-only">Pesquisar documentos</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pesquisar por referência, título ou processo" /></label>
          <label className="sr-only" htmlFor="documents-folder">Filtrar por pasta</label><select id="documents-folder" className="management-input documents-folder-filter" value={folder} onChange={(event) => setFolder(event.target.value)}>{folders.map((value) => <option key={value}>{value}</option>)}</select>
        </div>
        <div className="documents-list">
          {!filtered.length ? <div className="documents-empty"><FolderOpen aria-hidden="true" /><strong>{documents.length ? 'Nenhum resultado encontrado' : 'O seu arquivo começa aqui'}</strong><p>{documents.length ? 'Altere os termos de pesquisa ou escolha outra pasta.' : 'Crie uma minuta para começar a organizar o trabalho jurídico do escritório.'}</p></div> : filtered.map((document) => <Link className="document-list-item" href={`/workspace/editor/${document.id}`} key={document.id}>
            <span className="document-list-icon"><FileText aria-hidden="true" /></span>
            <span className="document-list-copy">
              <span className="document-list-title">
                {document.officeReference && <span className="management-status" style={{ marginRight: '0.5rem', fontSize: '0.72rem' }}>{document.officeReference}</span>}
                {document.title}
                {document.isPrivate && <LockKeyhole aria-label="Privado" />}
              </span>
              <span className="document-list-context">{document.caseReference ? `${document.caseReference} · ${document.caseTitle}` : document.clientName ?? 'Sem cliente ou processo associado'}</span>
              <span className="document-list-meta"><span>{document.folderName}</span><span>Atualizado em {dateLabel(document.updatedAt)}</span></span>
            </span>
            <span className={`document-status document-status--${document.status}`}>{statusLabels[document.status] ?? document.status}</span><ArrowUpRight className="document-open-icon" aria-hidden="true" />
          </Link>)}
        </div>
      </section>
    </div>

    <section className="management-card" style={{ marginTop: '1.5rem' }} aria-labelledby="office-templates-heading">
      <div className="management-card-heading">
        <div>
          <span className="management-card-kicker">MODELOS DO ESCRITÓRIO</span>
          <h2 id="office-templates-heading">Modelos de documentos e minutas padrão</h2>
        </div>
        <span className="legal-heading-icon"><BookTemplate aria-hidden="true" /></span>
      </div>
      <p className="management-intro">
        Utilize os modelos padrão ou crie modelos personalizados do seu escritório. Pode usar variáveis automáticas como <code>{'{{CLIENT_NAME}}'}</code>, <code>{'{{CLIENT_NIF}}'}</code>, <code>{'{{CASE_NUMBER}}'}</code>, <code>{'{{DOCUMENT_REF}}'}</code> e <code>{'{{DOCUMENT_DATE}}'}</code>.
      </p>

      <div style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', marginBottom: canCreate ? '1.25rem' : 0 }}>
        {templates.map((tpl) => (
          <article key={tpl.id} className="management-record" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.5rem' }}>
            <div>
              <div className="management-record-top">
                <strong>{tpl.title}</strong>
                <span className="management-status">{tpl.category.toUpperCase()}</span>
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted, #475569)', marginTop: '0.35rem' }}>
                {tpl.description || 'Modelo institucional do escritório.'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.5rem' }}>
              {canCreate && (
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => {
                    setSelectedTemplateId(tpl.id)
                    setDocTitle(tpl.title)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                >
                  Usar modelo
                </button>
              )}
              {!tpl.isBuiltIn && canManage && (
                <form action={deleteDocumentTemplate}>
                  <input type="hidden" name="templateId" value={tpl.id} />
                  <button type="submit" className="button-secondary" title="Excluir modelo">
                    <Trash2 size={14} aria-hidden="true" /> Excluir
                  </button>
                </form>
              )}
            </div>
          </article>
        ))}
      </div>

      {canCreate && (
        <form action={createDocumentTemplate} className="management-form" style={{ borderTop: '1px solid var(--border-subtle, #e2e8f0)', paddingTop: '1rem' }}>
          <strong style={{ fontSize: '0.95rem' }}>Guardar novo modelo do escritório</strong>
          <div className="documents-form-grid">
            <label className="management-label">Nome do modelo<input className="management-input" name="title" minLength={2} maxLength={160} required placeholder="Ex.: Contrato de Arrendamento Urbano" /></label>
            <label className="management-label">Categoria<select className="management-input" name="category" defaultValue="Contrato"><option value="Procuração">Procuração</option><option value="Contrato">Contrato</option><option value="Petição">Petição</option><option value="Parecer">Parecer</option><option value="Notificação">Notificação</option><option value="Geral">Geral</option></select></label>
          </div>
          <label className="management-label">Descrição breve <span className="optional-label">OPCIONAL</span><input className="management-input" name="description" maxLength={400} placeholder="Quando usar este modelo no escritório..." /></label>
          <label className="management-label">Texto base do modelo<textarea className="management-input management-textarea" name="bodyText" rows={5} required minLength={5} placeholder="Escreva o texto padrão do modelo. Pode incluir {{CLIENT_NAME}}, {{CLIENT_NIF}}, {{CASE_NUMBER}}, {{DOCUMENT_REF}}, {{DOCUMENT_DATE}}." /></label>
          <button className="button-secondary management-submit" type="submit"><Plus size={15} aria-hidden="true" /> Guardar modelo do escritório</button>
        </form>
      )}
    </section>
  </div>
}
