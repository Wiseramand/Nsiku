'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDownAZ, ArrowUpZA, CalendarDays, Download, FileArchive, FolderOpen, Plus, Search, Trash2, Upload } from 'lucide-react'

export type ArchiveRecord = {
  id: string
  title: string
  category: string
  fileName: string
  mimeType: string
  fileSize: number
  notes: string
  createdAt: string
  clientId: string | null
  clientName: string | null
  caseReference: string | null
  uploadedByName: string | null
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function ArchivesPanel({
  archives,
  clients,
  cases,
  canCreate,
  canManage,
}: {
  archives: ArchiveRecord[]
  clients: { id: string; name: string }[]
  cases: { id: string; reference: string; title: string }[]
  canCreate: boolean
  canManage: boolean
}) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [clientFilter, setClientFilter] = useState('all')
  const [sortBy, setSortBy] = useState<'alpha_asc' | 'alpha_desc' | 'date_desc' | 'date_asc'>('alpha_asc')
  const [groupByClient, setGroupByClient] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt-AO')
    const list = archives.filter((item) => {
      if (clientFilter === 'office' && item.clientId !== null) return false
      if (clientFilter !== 'all' && clientFilter !== 'office' && item.clientId !== clientFilter) return false
      if (!q) return true
      return `${item.title} ${item.fileName} ${item.category} ${item.clientName ?? ''} ${item.caseReference ?? ''}`
        .toLocaleLowerCase('pt-AO')
        .includes(q)
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'alpha_asc') return a.title.localeCompare(b.title, 'pt-AO')
      if (sortBy === 'alpha_desc') return b.title.localeCompare(a.title, 'pt-AO')
      if (sortBy === 'date_asc') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
  }, [archives, query, clientFilter, sortBy])

  const grouped = useMemo(() => {
    const map = new Map<string, { label: string; items: ArchiveRecord[] }>()
    for (const item of filteredAndSorted) {
      const key = item.clientId ?? '__office__'
      const label = item.clientName ?? 'Documentos Gerais do Escritório'
      const group = map.get(key)
      if (group) group.items.push(item)
      else map.set(key, { label, items: [item] })
    }
    return Array.from(map.entries()).sort((a, b) => {
      if (a[0] === '__office__') return -1
      if (b[0] === '__office__') return 1
      return a[1].label.localeCompare(b[1].label, 'pt-AO')
    })
  }, [filteredAndSorted])

  async function handleUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFeedback(null)
    setUploading(true)
    const form = event.currentTarget
    const formData = new FormData(form)
    try {
      const res = await fetch('/api/workspace/archives', { method: 'POST', body: formData })
      const data = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Erro ao carregar ficheiro.' })
      } else {
        form.reset()
        setFeedback({ type: 'ok', text: 'Documento carregado e arquivado com sucesso.' })
        router.refresh()
      }
    } catch {
      setFeedback({ type: 'error', text: 'Falha de ligação ao carregar ficheiro.' })
    } finally {
      setUploading(false)
    }
  }

  async function handleDelete(id: string) {
    setFeedback(null)
    try {
      const res = await fetch(`/api/workspace/archives/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json()
        setFeedback({ type: 'error', text: data.error || 'Erro ao excluir ficheiro.' })
      } else {
        setFeedback({ type: 'ok', text: 'Arquivo excluído com sucesso.' })
        router.refresh()
      }
    } catch {
      setFeedback({ type: 'error', text: 'Falha ao excluir arquivo.' })
    }
  }

  const renderItem = (item: ArchiveRecord) => (
    <article key={item.id} className="management-record" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
      <div style={{ minWidth: '220px', flex: 1 }}>
        <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <strong>{item.title}</strong>
          <span className="management-status">{item.category.toUpperCase()}</span>
        </div>
        <p style={{ fontSize: '0.83rem', color: 'var(--text-muted, #475569)', marginTop: '0.25rem' }}>
          {item.fileName} · {formatSize(item.fileSize)} · {new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(new Date(item.createdAt))}
          {item.caseReference ? ` · ${item.caseReference}` : ''}
        </p>
        {item.notes && <p style={{ fontSize: '0.82rem', color: 'var(--text-muted, #64748b)', marginTop: '0.2rem' }}>{item.notes}</p>}
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <a className="button-secondary" href={`/api/workspace/archives/${item.id}`} download>
          <Download size={14} aria-hidden="true" /> Baixar
        </a>
        {canManage && (
          <button type="button" className="button-secondary" onClick={() => handleDelete(item.id)} title="Excluir arquivo">
            <Trash2 size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </article>
  )

  return (
    <div className="legal-page">
      <section className="documents-intro">
        <div>
          <span className="management-card-kicker">ARQUIVOS DO ESCRITÓRIO &amp; CLIENTES</span>
          <h1>Repositório seguro de documentos.</h1>
          <p>Carregue e organize documentos importantes do escritório e de cada cliente em PDF, Word, Excel, imagens e outros formatos.</p>
        </div>
        <div className="documents-intro-mark" aria-hidden="true"><FileArchive /></div>
      </section>

      {feedback && (
        <p className={`management-result${feedback.type === 'error' ? ' management-result--error' : ''}`} role="status">
          {feedback.text}
        </p>
      )}

      <div className="management-grid management-grid--two legal-grid">
        {canCreate && (
          <section className="management-card" aria-labelledby="archive-upload-heading">
            <div className="management-card-heading">
              <div>
                <span className="management-card-kicker">UPLOAD DE DOCUMENTO</span>
                <h2 id="archive-upload-heading">Guardar novo arquivo</h2>
              </div>
              <span className="legal-heading-icon"><Upload aria-hidden="true" /></span>
            </div>
            <p className="management-intro">Formatos aceites: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV, PNG, JPG, WEBP (até 15 MB).</p>
            <form onSubmit={handleUpload} className="management-form">
              <label className="management-label">
                Ficheiro
                <input
                  className="management-input"
                  type="file"
                  name="file"
                  required
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp"
                />
              </label>
              <label className="management-label">
                Título do documento
                <input className="management-input" name="title" maxLength={180} placeholder="Ex.: Certidão Comercial ou BI do Cliente" />
              </label>
              <div className="legal-form-grid">
                <label className="management-label">
                  Categoria
                  <select className="management-input" name="category" defaultValue="Geral">
                    <option value="Geral">Geral</option>
                    <option value="Escritório">Documentos do Escritório</option>
                    <option value="Identificação / NIF">Identificação / NIF</option>
                    <option value="Procuração">Procuração</option>
                    <option value="Contrato">Contrato</option>
                    <option value="Certidão">Certidão / Registo</option>
                    <option value="Peça Processual">Peça Processual</option>
                    <option value="Comprovativo">Comprovativo / Pagamento</option>
                  </select>
                </label>
                <label className="management-label">
                  Cliente <span className="optional-label">OPCIONAL</span>
                  <select className="management-input" name="clientId" defaultValue="">
                    <option value="">Documento geral do escritório</option>
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
              </div>
              <label className="management-label">
                Processo <span className="optional-label">OPCIONAL</span>
                <select className="management-input" name="caseId" defaultValue="">
                  <option value="">Sem processo associado</option>
                  {cases.map((c) => <option key={c.id} value={c.id}>{c.reference} · {c.title}</option>)}
                </select>
              </label>
              <label className="management-label">Notas <span className="optional-label">OPCIONAL</span><textarea className="management-input management-textarea" name="notes" rows={2} maxLength={1000} /></label>
              <button type="submit" className="button-primary management-submit" disabled={uploading}>
                <Plus size={15} aria-hidden="true" /> {uploading ? 'A carregar...' : 'Carregar e arquivar'}
              </button>
            </form>
          </section>
        )}

        <section className="management-card" aria-labelledby="archive-list-heading">
          <div className="management-card-heading">
            <div>
              <span className="management-card-kicker">ARQUIVO ORGANIZADO</span>
              <h2 id="archive-list-heading">Documentos arquivados</h2>
            </div>
            <span className="management-count">{String(filteredAndSorted.length).padStart(2, '0')}</span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
            <label className="documents-search" style={{ flex: '1 1 200px' }}>
              <Search aria-hidden="true" />
              <span className="sr-only">Pesquisar arquivos</span>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Pesquisar por título, ficheiro ou cliente..." />
            </label>
            <select className="management-input" style={{ width: 'auto' }} value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} aria-label="Filtrar por cliente">
              <option value="all">Todos os clientes e escritório</option>
              <option value="office">Apenas documentos do escritório</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className="management-input" style={{ width: 'auto' }} value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} aria-label="Ordenar arquivos">
              <option value="alpha_asc">Ordem alfabética (A–Z)</option>
              <option value="alpha_desc">Ordem alfabética (Z–A)</option>
              <option value="date_desc">Mais recentes primeiro</option>
              <option value="date_asc">Mais antigos primeiro</option>
            </select>
            <button type="button" className="button-secondary" onClick={() => setGroupByClient((prev) => !prev)}>
              {sortBy.startsWith('alpha') ? <ArrowDownAZ size={14} /> : sortBy === 'date_desc' ? <CalendarDays size={14} /> : <ArrowUpZA size={14} />}
              {groupByClient ? 'Agrupado por cliente' : 'Lista única'}
            </button>
          </div>

          <div className="management-record-list">
            {filteredAndSorted.length === 0 ? (
              <div className="documents-empty">
                <FolderOpen aria-hidden="true" />
                <strong>Nenhum arquivo encontrado</strong>
                <p>Carregue documentos importantes do escritório ou dos seus clientes.</p>
              </div>
            ) : groupByClient ? (
              grouped.map(([key, group]) => (
                <div key={key} style={{ marginBottom: '1rem' }}>
                  <h3 style={{ fontSize: '0.88rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted, #475569)', marginBottom: '0.5rem', borderBottom: '1px solid var(--border-subtle, #e2e8f0)', paddingBottom: '0.25rem' }}>
                    {group.label} ({group.items.length})
                  </h3>
                  <div className="management-record-list">{group.items.map(renderItem)}</div>
                </div>
              ))
            ) : (
              filteredAndSorted.map(renderItem)
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
