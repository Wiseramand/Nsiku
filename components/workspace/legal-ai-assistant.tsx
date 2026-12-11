'use client'

import { FormEvent, useState } from 'react'
import { ArrowUpRight, FileSearch, LoaderCircle, Sparkles } from 'lucide-react'

type AnalysisMode = 'review' | 'summary' | 'obligations' | 'draft'

const modes: { value: AnalysisMode; label: string; description: string }[] = [
  { value: 'review', label: 'Analisar documento', description: 'Identifique pontos de atenção e questões a confirmar.' },
  { value: 'summary', label: 'Resumir', description: 'Obtenha um resumo organizado e fiel ao texto.' },
  { value: 'obligations', label: 'Extrair obrigações', description: 'Liste obrigações, prazos e responsáveis mencionados.' },
  { value: 'draft', label: 'Apoiar minuta', description: 'Receba uma estrutura inicial baseada nas instruções fornecidas.' },
]

export function LegalAiAssistant() {
  const [mode, setMode] = useState<AnalysisMode>('review')
  const [documentText, setDocumentText] = useState('')
  const [referenceText, setReferenceText] = useState('')
  const [request, setRequest] = useState('')
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!documentText.trim()) {
      setError('Insira o texto que pretende analisar.')
      return
    }

    setLoading(true)
    setError('')
    setAnswer('')
    try {
      const response = await fetch('/api/workspace/intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, documentText, referenceText, request }),
      })
      if (!response.ok || !response.body) {
        const payload = await response.json().catch(() => null)
        throw new Error(payload?.error ?? 'Não foi possível iniciar a análise. Tente novamente.')
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        setAnswer((current) => current + decoder.decode(value, { stream: true }))
      }
      const remaining = decoder.decode()
      if (remaining) setAnswer((current) => current + remaining)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Ocorreu um erro inesperado.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="legal-ai-page">
      <header className="management-heading legal-ai-heading">
        <div className="management-heading-icon" aria-hidden="true"><Sparkles size={19} /></div>
        <div><span className="eyebrow">FASE 08 · NSIKU INTELLIGENCE</span><h1>Inteligência jurídica, com supervisão.</h1><p>Analise, resuma e organize textos jurídicos com apoio de IA — mantendo o profissional no controlo.</p></div>
      </header>

      <div className="legal-ai-notice" role="note"><FileSearch size={18} aria-hidden="true" /><p><strong>Privacidade por desenho.</strong> Só o texto que inserir abaixo será enviado para análise. Não procuramos nem anexamos documentos do escritório automaticamente.</p></div>

      <div className="legal-ai-layout">
        <form className="management-card legal-ai-form" onSubmit={handleSubmit}>
          <div className="management-card-heading"><div><span className="management-card-kicker">ASSISTENTE NSIKU</span><h2>O que pretende fazer?</h2></div></div>
          <div className="legal-ai-modes" role="group" aria-label="Tipo de análise">
            {modes.map((item) => <button key={item.value} type="button" className={`legal-ai-mode${mode === item.value ? ' is-selected' : ''}`} onClick={() => setMode(item.value)} aria-pressed={mode === item.value}><strong>{item.label}</strong><span>{item.description}</span></button>)}
          </div>
          <label className="management-label" htmlFor="legal-ai-document">Texto para análise <span>(obrigatório)</span></label>
          <textarea className="management-input management-textarea legal-ai-document" id="legal-ai-document" value={documentText} onChange={(event) => setDocumentText(event.target.value)} maxLength={14000} required placeholder="Cole apenas o conteúdo necessário. Evite dados pessoais que não sejam relevantes." />
          <div className="legal-ai-count">{documentText.length.toLocaleString('pt-AO')} / 14 000 caracteres</div>
          {mode === 'review' && <><label className="management-label" htmlFor="legal-ai-reference">Texto de comparação <span>(opcional)</span></label><textarea className="management-input management-textarea legal-ai-reference" id="legal-ai-reference" value={referenceText} onChange={(event) => setReferenceText(event.target.value)} maxLength={14000} placeholder="Cole aqui uma cláusula ou versão alternativa para comparação." /></>}
          <label className="management-label" htmlFor="legal-ai-request">Orientações adicionais <span>(opcional)</span></label>
          <input className="management-input" id="legal-ai-request" value={request} onChange={(event) => setRequest(event.target.value)} maxLength={1200} placeholder="Ex.: foque nos prazos e nas responsabilidades." />
          {error && <p className="legal-ai-error" role="alert">{error}</p>}
          <button className="button-primary legal-ai-submit" type="submit" disabled={loading || !documentText.trim()}>{loading ? <><LoaderCircle size={16} className="legal-ai-spinner" /> A analisar…</> : <>Analisar texto <ArrowUpRight size={16} /></>}</button>
          <p className="legal-ai-privacy">A análise é processada pela IA e não fica guardada no histórico da aplicação. Reveja sempre o resultado antes de o utilizar.</p>
        </form>

        <section className="management-card legal-ai-result" aria-labelledby="legal-ai-result-title">
          <div className="management-card-heading"><div><span className="management-card-kicker">RESULTADO</span><h2 id="legal-ai-result-title">Assistência, não substituição</h2></div></div>
          {answer ? <div className="legal-ai-answer" aria-live="polite">{answer}</div> : <div className="legal-ai-empty"><span><Sparkles size={20} /></span><strong>A sua análise aparecerá aqui</strong><p>Escolha uma tarefa, insira o texto e inicie a análise. A resposta será apresentada progressivamente.</p></div>}
          <div className="legal-ai-disclaimer"><strong>Revisão profissional necessária</strong><p>A IA pode cometer erros e não consulta fontes oficiais de legislação ou jurisprudência. Confirme todas as referências legais e conclusões com um profissional qualificado em Angola.</p></div>
        </section>
      </div>
    </div>
  )
}
