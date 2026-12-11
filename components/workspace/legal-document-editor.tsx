'use client'

import { useCallback, useRef, useState } from 'react'
import Link from 'next/link'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { TextStyle } from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import Highlight from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import FontFamily from '@tiptap/extension-font-family'
import { Table } from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import { AlignCenter, AlignLeft, AlignRight, ArrowLeft, Bold, Check, ChevronDown, Clock3, Download, FileText, Heading1, Heading2, Highlighter, Italic, Link2, List, ListOrdered, LoaderCircle, LockKeyhole, Minus, Palette, Printer, Redo2, Save, Strikethrough, Table2, Underline, Undo2 } from 'lucide-react'
import { restoreDocumentVersion, saveDocument } from '@/app/workspace/documents/actions'

export type LegalEditorJson = ReturnType<NonNullable<ReturnType<typeof useEditor>>['getJSON']>
type JSONContent = LegalEditorJson
type VersionRecord = { id: string; versionNumber: number; title: string; createdAt: Date; authorName: string | null }
type DocumentRecord = { id: string; officeReference?: string | null; title: string; content: JSONContent; folderName: string; status: string; clientName: string | null; caseLabel: string | null; isPrivate: boolean }

const fontOptions = ['Arial', 'Calibri', 'Georgia', 'Times New Roman', 'Verdana']
const sizeOptions = ['10px', '11px', '12px', '14px', '16px', '18px', '24px', '32px']
const templates: Record<string, unknown> = {
  petition: { type: 'doc', content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'PETIÇÃO' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Exmo. Senhor Juiz de Direito do {{COURT_NAME}}' }] },
    { type: 'paragraph' },
    { type: 'paragraph', content: [{ type: 'text', text: '{{CLIENT_NAME}}, representado(a) pelo(a) advogado(a) {{LAWYER_NAME}}, vem, respeitosamente, expor e requerer o seguinte:' }] },
    { type: 'paragraph' },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'DOS FACTOS' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Descreva os factos relevantes para o processo {{CASE_NUMBER}}.' }] },
    { type: 'paragraph' },
    { type: 'paragraph', content: [{ type: 'text', text: 'Pede deferimento.\n{{DOCUMENT_DATE}}' }] },
  ] },
  power: { type: 'doc', content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'PROCURAÇÃO' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Eu, {{CLIENT_NAME}}, titular do NIF {{CLIENT_NIF}}, constituo como meu/minha bastante procurador(a) {{LAWYER_NAME}}, a quem confiro os poderes necessários para me representar nos termos da lei.' }] },
    { type: 'paragraph' },
    { type: 'paragraph', content: [{ type: 'text', text: 'Luanda, {{DOCUMENT_DATE}}' }] },
    { type: 'paragraph' },
    { type: 'paragraph', content: [{ type: 'text', text: '________________________________\n{{CLIENT_NAME}}' }] },
  ] },
  opinion: { type: 'doc', content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'PARECER JURÍDICO' }] },
    { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Cliente: ' }, { type: 'text', text: '{{CLIENT_NAME}}' }] },
    { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Processo: ' }, { type: 'text', text: '{{CASE_NUMBER}}' }] },
    { type: 'paragraph' },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Questão submetida' }] },
    { type: 'paragraph' },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Análise' }] },
    { type: 'paragraph' },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Conclusão' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Luanda, {{DOCUMENT_DATE}} · {{LAWYER_NAME}}' }] },
  ] },
}

function ToolButton({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className={`editor-tool${active ? ' editor-tool--active' : ''}`} aria-label={label} title={label} aria-pressed={active} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={onClick}>{children}</button>
}

type FirmBranding = {
  name: string
  nif: string | null
  email: string | null
  phone: string | null
  address: string | null
  website: string | null
  logoDataUrl: string | null
  headerText: string
  footerText: string
}

export function LegalDocumentEditor({ document, versions, firmName = 'Escritório Jurídico', firmBranding, canEdit, result }: { document: DocumentRecord; versions: VersionRecord[]; firmName?: string; firmBranding?: FirmBranding; canEdit: boolean; result?: string }) {
  const [title, setTitle] = useState(document.title)
  const [showLetterhead, setShowLetterhead] = useState(true)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  const [wordCount, setWordCount] = useState(0)
  const [activeTemplate, setActiveTemplate] = useState('')
  const latestTitle = useRef(title)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const scheduleSave = useCallback((content: JSONContent) => {
    if (!canEdit) return
    if (timer.current) clearTimeout(timer.current)
    setSaveState('saving')
    timer.current = setTimeout(async () => {
      const result = await saveDocument(document.id, latestTitle.current, content)
      setSaveState(result.ok ? 'saved' : 'error')
    }, 900)
  }, [canEdit, document.id])

  const editor = useEditor({
    immediatelyRender: false,
    editable: canEdit,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      TextStyle.extend({
        addAttributes() {
          return {
            ...this.parent?.(),
            fontSize: {
              default: null,
              parseHTML: (element) => element.style.fontSize || null,
              renderHTML: (attributes) => attributes.fontSize ? { style: `font-size:${attributes.fontSize}` } : {},
            },
          }
        },
      }),
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      FontFamily,
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: document.content,
    onCreate: ({ editor: current }) => setWordCount(current.getText().trim().split(/\s+/).filter(Boolean).length),
    onUpdate: ({ editor: current }) => {
      setWordCount(current.getText().trim().split(/\s+/).filter(Boolean).length)
      scheduleSave(current.getJSON())
    },
  })

  latestTitle.current = title
  if (!editor) return <div className="editor-loading" role="status"><LoaderCircle aria-hidden="true" /> A preparar o editor jurídico…</div>

  const active = (name: string, attrs?: Record<string, unknown>) => editor.isActive(name, attrs)
  const selectTemplate = (key: string) => {
    const content = templates[key]
    if (!content || !canEdit) return
    editor.commands.setContent(content as JSONContent)
    setActiveTemplate(key)
  }
  const updateTitle = (value: string) => {
    setTitle(value)
    latestTitle.current = value
    scheduleSave(editor.getJSON())
  }

  const activeName = firmBranding?.name ?? firmName
  const footerLine = [firmBranding?.address, firmBranding?.phone ? `Tel: ${firmBranding.phone}` : null, firmBranding?.email, firmBranding?.nif ? `NIF: ${firmBranding.nif}` : null].filter(Boolean).join(' · ')

  const downloadDocument = () => {
    const htmlBody = editor.getHTML()
    const logoImg = firmBranding?.logoDataUrl ? `<img src="${firmBranding.logoDataUrl}" alt="Logo" style="max-height:54px;max-width:140px;object-fit:contain;" />` : ''
    const html = `<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:Georgia,serif;max-width:794px;margin:40px auto;padding:0 32px;color:#0f172a;line-height:1.6}header{border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:24px;display:flex;justify-content:space-between;align-items:center;gap:16px}footer{border-top:1px solid #cbd5e1;padding-top:10px;margin-top:40px;font-size:12px;color:#475569;text-align:center}table{width:100%;border-collapse:collapse}td,th{border:1px solid #cbd5e1;padding:6px 8px}</style></head><body><header><div style="display:flex;align-items:center;gap:12px">${logoImg}<div><strong style="font-size:16px;text-transform:uppercase;display:block">${activeName}</strong><small style="color:#475569">${firmBranding?.headerText || 'Advocacia e Consultoria Jurídica'}</small></div></div><div style="text-align:right;font-size:12px">${document.officeReference ? `<div><strong>Ref.:</strong> ${document.officeReference}</div>` : ''}${document.caseLabel ? `<div><strong>Processo:</strong> ${document.caseLabel}</div>` : ''}</div></header><main>${htmlBody}</main><footer><div>${firmBranding?.footerText || `Documento oficial emitido por ${activeName}.`}</div>${footerLine ? `<div>${footerLine}</div>` : ''}</footer></body></html>`
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = window.document.createElement('a')
    link.href = url
    link.download = `${(document.officeReference ?? title).replace(/[^a-zA-Z0-9_-]/g, '_')}.html`
    link.click()
    URL.revokeObjectURL(url)
  }

  return <main className="legal-editor-page">
    <header className="editor-topline">
      <Link className="editor-back-link" href="/workspace/documents"><ArrowLeft aria-hidden="true" /> Arquivo documental</Link>
      <div className={`editor-save-indicator editor-save-indicator--${saveState}`} role="status" aria-live="polite">{saveState === 'saving' ? <LoaderCircle aria-hidden="true" /> : saveState === 'error' ? <Save aria-hidden="true" /> : <Check aria-hidden="true" />}{saveState === 'saving' ? 'A guardar…' : saveState === 'error' ? 'Não guardado' : 'Todas as alterações guardadas'}</div>
    </header>
    {result === 'restore-error' && <p className="management-result management-result--error" role="status">Não foi possível restaurar esta versão.</p>}
    {result === 'version-restored' && <p className="management-result" role="status">Versão restaurada. A alteração foi registada como uma nova versão.</p>}
    {!canEdit && <p className="editor-readonly-note"><LockKeyhole aria-hidden="true" /> Acesso de leitura — não tem autorização para alterar este documento.</p>}
    <div className="editor-document-header">
      <div><label className="editor-title-label" htmlFor="document-title">TÍTULO DO DOCUMENTO</label><input id="document-title" className="editor-title-input" value={title} maxLength={180} readOnly={!canEdit} onChange={(event) => updateTitle(event.target.value)} /></div>
      <div className="editor-context-pills">{document.officeReference && <span><strong>REF. {document.officeReference}</strong></span>}<span>{document.folderName}</span>{document.isPrivate && <span><LockKeyhole aria-hidden="true" /> Privado</span>}{document.caseLabel && <span>{document.caseLabel}</span>}{document.clientName && <span>{document.clientName}</span>}</div>
    </div>
    <div className="editor-toolbar" role="toolbar" aria-label="Formatação do documento">
      <select className="editor-select editor-font-select" aria-label="Família tipográfica" disabled={!canEdit} value={editor.getAttributes('textStyle').fontFamily ?? 'Georgia'} onChange={(event) => editor.chain().focus().setFontFamily(event.target.value).run()}>{fontOptions.map((font) => <option key={font} value={font}>{font}</option>)}</select>
      <select className="editor-select editor-size-select" aria-label="Tamanho da letra" disabled={!canEdit} defaultValue="16px" onChange={(event) => editor.chain().focus().setMark('textStyle', { fontSize: event.target.value }).run()}>{sizeOptions.map((size) => <option key={size} value={size}>{Number.parseInt(size, 10)}</option>)}</select>
      <span className="editor-toolbar-divider" />
      <ToolButton label="Negrito" active={active('bold')} disabled={!canEdit} onClick={() => editor.chain().focus().toggleBold().run()}><Bold /></ToolButton>
      <ToolButton label="Itálico" active={active('italic')} disabled={!canEdit} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic /></ToolButton>
      <ToolButton label="Sublinhado" active={active('underline')} disabled={!canEdit} onClick={() => editor.chain().focus().toggleUnderline().run()}><Underline /></ToolButton>
      <ToolButton label="Tachado" active={active('strike')} disabled={!canEdit} onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough /></ToolButton>
      <label className="editor-color-tool" title="Cor do texto"><Palette /><span className="sr-only">Cor do texto</span><input type="color" disabled={!canEdit} aria-label="Escolher cor do texto" onChange={(event) => editor.chain().focus().setColor(event.target.value).run()} /></label>
      <ToolButton label="Realçar texto" active={active('highlight')} disabled={!canEdit} onClick={() => editor.chain().focus().toggleHighlight({ color: '#f4e5b8' }).run()}><Highlighter /></ToolButton>
      <span className="editor-toolbar-divider" />
      <ToolButton label="Alinhar à esquerda" active={active('paragraph', { textAlign: 'left' })} disabled={!canEdit} onClick={() => editor.chain().focus().setTextAlign('left').run()}><AlignLeft /></ToolButton>
      <ToolButton label="Centrar" active={active('paragraph', { textAlign: 'center' })} disabled={!canEdit} onClick={() => editor.chain().focus().setTextAlign('center').run()}><AlignCenter /></ToolButton>
      <ToolButton label="Alinhar à direita" active={active('paragraph', { textAlign: 'right' })} disabled={!canEdit} onClick={() => editor.chain().focus().setTextAlign('right').run()}><AlignRight /></ToolButton>
      <ToolButton label="Lista com marcas" active={active('bulletList')} disabled={!canEdit} onClick={() => editor.chain().focus().toggleBulletList().run()}><List /></ToolButton>
      <ToolButton label="Lista numerada" active={active('orderedList')} disabled={!canEdit} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered /></ToolButton>
      <span className="editor-toolbar-divider" />
      <ToolButton label="Inserir ligação" disabled={!canEdit} onClick={() => { const href = window.prompt('Endereço da ligação'); if (href) editor.chain().focus().setLink({ href }).run() }}><Link2 /></ToolButton>
      <ToolButton label="Inserir tabela" disabled={!canEdit} onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 /></ToolButton>
      <ToolButton label="Inserir separador" disabled={!canEdit} onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus /></ToolButton>
      <button className="editor-template-select" type="button" disabled={!canEdit} onClick={() => selectTemplate(activeTemplate === 'petition' ? 'power' : 'petition')} aria-label="Inserir modelo de documento">Modelos <ChevronDown /></button>
      <span className="editor-toolbar-spacer" />
      <ToolButton label="Anular" disabled={!canEdit || !editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><Undo2 /></ToolButton>
      <ToolButton label="Refazer" disabled={!canEdit || !editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}><Redo2 /></ToolButton>
      <button type="button" className="editor-print-button" onClick={() => setShowLetterhead((prev) => !prev)}>{showLetterhead ? 'Ocultar timbrado' : 'Mostrar timbrado'}</button>
      <button type="button" className="editor-print-button" onClick={downloadDocument}><Download /> Baixar</button>
      <button type="button" className="editor-print-button" onClick={() => window.print()}><Printer /> Imprimir / PDF</button>
    </div>
    <div className="editor-template-row" aria-label="Modelos jurídicos">
      <span>Inserir modelo:</span>
      <button type="button" disabled={!canEdit} onClick={() => selectTemplate('petition')}><Heading1 /> Petição</button>
      <button type="button" disabled={!canEdit} onClick={() => selectTemplate('power')}><FileText aria-hidden="true" /> Procuração</button>
      <button type="button" disabled={!canEdit} onClick={() => selectTemplate('opinion')}><Heading2 /> Parecer jurídico</button>
    </div>
    <div className="editor-paper-workspace">
      <div className="editor-ruler" aria-hidden="true"><span>0</span><span>2</span><span>4</span><span>6</span><span>8</span><span>10</span><span>12</span><span>14</span><span>16</span></div>
      <section className="editor-paper" aria-label="Página do documento A4">
        {showLetterhead && (
          <header style={{ borderBottom: '2px solid #1e293b', paddingBottom: '0.75rem', marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {firmBranding?.logoDataUrl && (
                <img src={firmBranding.logoDataUrl} alt={`Logotipo ${activeName}`} style={{ maxHeight: '48px', maxWidth: '120px', objectFit: 'contain' }} />
              )}
              <div>
                <strong style={{ fontSize: '1.05rem', letterSpacing: '0.04em', textTransform: 'uppercase', color: '#0f172a', display: 'block' }}>{activeName}</strong>
                <small style={{ color: '#475569', letterSpacing: '0.04em', fontSize: '0.74rem' }}>{firmBranding?.headerText || 'Advocacia e Consultoria Jurídica'}</small>
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '0.76rem', color: '#334155' }}>
              {document.officeReference && <div><strong>Ref.:</strong> {document.officeReference}</div>}
              {document.caseLabel && <div><strong>Processo:</strong> {document.caseLabel}</div>}
            </div>
          </header>
        )}
        <EditorContent editor={editor} className="legal-rich-editor" />
        {showLetterhead && (
          <footer style={{ borderTop: '1px solid #cbd5e1', marginTop: '2rem', paddingTop: '0.6rem', fontSize: '0.72rem', color: '#475569', textAlign: 'center' }}>
            <div>{firmBranding?.footerText || `Documento oficial emitido por ${activeName}.`}</div>
            {footerLine && <div style={{ marginTop: '0.15rem' }}>{footerLine}</div>}
          </footer>
        )}
        <span className="editor-page-number">{activeName} · {document.officeReference ?? 'DOC'} · {document.status === 'draft' ? 'RASCUNHO' : document.status.toUpperCase()}</span>
      </section>
    </div>
    <footer className="editor-statusbar"><span>{wordCount} palavras</span><span>Formato A4 · Retrato</span><span>Zoom 100%</span></footer>
    <aside className="editor-history" aria-labelledby="editor-history-title">
      <div className="editor-history-heading"><div><span className="management-card-kicker">CONTROLO DOCUMENTAL</span><h2 id="editor-history-title"><Clock3 /> Histórico de versões</h2></div><span>{versions.length} registos</span></div>
      <ol className="editor-version-list">{versions.map((version) => <li key={version.id}>
        <span className="editor-version-marker">v{version.versionNumber}</span>
        <span className="editor-version-copy"><strong>{version.title}</strong><small>{new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium', timeStyle: 'short' }).format(version.createdAt)} · {version.authorName ?? 'Utilizador do escritório'}</small></span>
        {canEdit && <form action={restoreDocumentVersion}><input type="hidden" name="documentId" value={document.id} /><input type="hidden" name="versionId" value={version.id} /><button type="submit" className="editor-restore-button" aria-label={`Restaurar versão ${version.versionNumber}`}>Restaurar</button></form>}
      </li>)}</ol>
    </aside>
  </main>
}

