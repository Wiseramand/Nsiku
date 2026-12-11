'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, FileText, FolderOpen, LockKeyhole, Plus, Search, ShieldCheck } from 'lucide-react'
import { createDocument } from '@/app/workspace/documents/actions'

type DocumentRecord = {
  id: string
  title: string
  folderName: string
  isPrivate: boolean
  status: string
  updatedAt: Date
  clientName: string | null
  caseReference: string | null
  caseTitle: string | null
}

type Option = { id: string; label: string }
const dateLabel = (date: Date) => new Intl.DateTimeFormat('pt-AO', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
const statusLabels: Record<string, string> = { draft: 'RASCUNHO', in_review: 'EM REVISÃO', approved: 'APROVADO' }

export function DocumentsLibrary({
  documents,
  clients,
  cases,
  canCreate,
  result,
}: {
  documents: DocumentRecord[]
  clients: Option[]
  cases: Option[]
  canCreate: boolean
  result?: string
}) {
  const [query, setQuery] = useState('')
  const [folder, setFolder] = useState('Todas as pastas')
  const folders = useMemo(() => ['Todas as pastas', ...new Set(documents.map((document) => document.folderName))], [documents])
  const filtered = documents.filter((document) => {
    const matchesQuery = `${document.title} ${document.clientName ?? ''} ${document.caseReference ?? ''}`.toLocaleLowerCase('pt-AO').includes(query.toLocaleLowerCase('pt-AO'))
    return matchesQuery && (folder === 'Todas as pastas' || document.folderName === folder)
  })

  return <div className="documents-page">
    <section className="documents-intro">
      <div><span className="management-card-kicker">NSIKU DOCUMENTOS · ESPAÇO SEGURO</span><h1>Redija com rigor. Guarde com confiança.</h1><p>Minutas, contratos e peças jurídicas organizados por cliente e processo, com versões registadas no escritório.</p></div>
      <div className="documents-intro-mark" aria-hidden="true"><FileText /></div>
    </section>
    <div className="documents-security-note"><ShieldCheck aria-hidden="true" /><span><strong>Isolamento por escritório ativo</strong><small>Documentos privados só são visíveis para si e para perfis com autorização de gestão documental.</small></span></div>
    {result === 'save-error' && <p className="management-result management-result--error" role="status">Não foi possível criar o documento. Confirme os dados associados e tente novamente.</p>}
    {result === 'invalid' && <p className="management-result management-result--error" role="status">Verifique os campos obrigatórios e tente novamente.</p>}
    <div className="documents-workspace-grid">
      {canCreate && <section className="management-card documents-create-card" aria-labelledby="documents-create-title">
        <div className="management-card-heading"><div><span className="management-card-kicker">NOVO DOCUMENTO</span><h2 id="documents-create-title">Começar uma minuta</h2></div><span className="legal-heading-icon"><Plus aria-hidden="true" /></span></div>
        <p className="management-intro">Escolha um título e contexto. Pode associar o documento a um cliente ou processo autorizado.</p>
        <form action={createDocument} className="management-form">
          <label className="management-label">Título<input className="management-input" name="title" minLength={2} maxLength={180} required defaultValue="Nova minuta jurídica" /></label>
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
          <label className="documents-search"><Search aria-hidden="true" /><span className="sr-only">Pesquisar documentos</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pesquisar por título ou processo" /></label>
          <label className="sr-only" htmlFor="documents-folder">Filtrar por pasta</label><select id="documents-folder" className="management-input documents-folder-filter" value={folder} onChange={(event) => setFolder(event.target.value)}>{folders.map((value) => <option key={value}>{value}</option>)}</select>
        </div>
        <div className="documents-list">
          {!filtered.length ? <div className="documents-empty"><FolderOpen aria-hidden="true" /><strong>{documents.length ? 'Nenhum resultado encontrado' : 'O seu arquivo começa aqui'}</strong><p>{documents.length ? 'Altere os termos de pesquisa ou escolha outra pasta.' : 'Crie uma minuta para começar a organizar o trabalho jurídico do escritório.'}</p></div> : filtered.map((document) => <Link className="document-list-item" href={`/workspace/editor/${document.id}`} key={document.id}>
            <span className="document-list-icon"><FileText aria-hidden="true" /></span>
            <span className="document-list-copy"><span className="document-list-title">{document.title}{document.isPrivate && <LockKeyhole aria-label="Privado" />}</span><span className="document-list-context">{document.caseReference ? `${document.caseReference} · ${document.caseTitle}` : document.clientName ?? 'Sem cliente ou processo associado'}</span><span className="document-list-meta"><span>{document.folderName}</span><span>Atualizado em {dateLabel(document.updatedAt)}</span></span></span>
            <span className={`document-status document-status--${document.status}`}>{statusLabels[document.status] ?? document.status}</span><ArrowUpRight className="document-open-icon" aria-hidden="true" />
          </Link>)}
        </div>
      </section>
    </div>
  </div>
}
