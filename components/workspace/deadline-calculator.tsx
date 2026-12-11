'use client'

import { useMemo, useState } from 'react'
import { Calculator, CalendarPlus, Clock } from 'lucide-react'
import { createCalendarEvent } from '@/app/workspace/legal/actions'

// Feriados nacionais fixos em Angola (MM-DD)
const angolaFixedHolidays = new Set([
  '01-01', // Ano Novo
  '02-04', // Início da Luta Armada
  '03-08', // Dia Internacional da Mulher
  '03-23', // Dia da Libertação da África Austral
  '04-04', // Dia da Paz e Reconciliação Nacional
  '05-01', // Dia Internacional do Trabalhador
  '09-17', // Dia do Fundador da Nação e dos Heróis Nacionais
  '11-02', // Dia dos Finados
  '11-11', // Dia da Independência Nacional
  '12-25', // Dia de Natal e da Família
])

function isNonWorkingDay(date: Date) {
  const day = date.getDay()
  if (day === 0 || day === 6) return true
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return angolaFixedHolidays.has(`${mm}-${dd}`)
}

function calculateDeadline(startDateStr: string, days: number, mode: 'business' | 'continuous') {
  if (!startDateStr || !Number.isFinite(days) || days < 1) return null
  const current = new Date(`${startDateStr}T09:00:00`)
  if (Number.isNaN(current.getTime())) return null

  if (mode === 'business') {
    let remaining = days
    while (remaining > 0) {
      current.setDate(current.getDate() + 1)
      if (!isNonWorkingDay(current)) {
        remaining -= 1
      }
    }
  } else {
    current.setDate(current.getDate() + days)
    while (isNonWorkingDay(current)) {
      current.setDate(current.getDate() + 1)
    }
  }

  const yyyy = current.getFullYear()
  const mm = String(current.getMonth() + 1).padStart(2, '0')
  const dd = String(current.getDate()).padStart(2, '0')
  const isoLocal = `${yyyy}-${mm}-${dd}T09:00`

  const now = new Date()
  const diffDays = Math.ceil((current.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  const formatted = new Intl.DateTimeFormat('pt-AO', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(current)

  return { isoLocal, formatted, diffDays }
}

export function DeadlineCalculator({
  cases,
  canManage,
}: {
  cases: { id: string; reference: string; title: string }[]
  canManage: boolean
}) {
  const todayStr = new Date().toISOString().slice(0, 10)
  const [startDate, setStartDate] = useState(todayStr)
  const [days, setDays] = useState(10)
  const [mode, setMode] = useState<'business' | 'continuous'>('continuous')
  const [title, setTitle] = useState('Prazo processual — Contestação / Resposta')
  const [caseId, setCaseId] = useState('')

  const result = useMemo(() => calculateDeadline(startDate, days, mode), [startDate, days, mode])

  return (
    <section className="management-card" style={{ marginBottom: '1.5rem' }} aria-labelledby="deadline-calc-heading">
      <div className="management-card-heading">
        <div>
          <span className="management-card-kicker">CONTROLO DE PRAZOS PROCESSUAIS</span>
          <h2 id="deadline-calc-heading">Calculadora de prazos (com feriados de Angola)</h2>
        </div>
        <span className="legal-heading-icon"><Calculator aria-hidden="true" /></span>
      </div>
      <p className="management-intro">
        Calcule o vencimento em dias corridos (com prorrogação automática para o 1.º dia útil seguinte) ou em dias úteis, considerando fins de semana e feriados nacionais de Angola.
      </p>

      <div className="legal-form-grid" style={{ alignItems: 'end' }}>
        <label className="management-label">
          Data da notificação / início
          <input className="management-input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </label>
        <label className="management-label">
          Duração do prazo (dias)
          <input className="management-input" type="number" min={1} max={365} value={days} onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))} />
        </label>
        <label className="management-label">
          Regra de contagem
          <select className="management-input" value={mode} onChange={(e) => setMode(e.target.value as 'business' | 'continuous')}>
            <option value="continuous">Dias corridos (CPC — prorroga se feriado/FDS)</option>
            <option value="business">Apenas dias úteis</option>
          </select>
        </label>
      </div>

      {result && (
        <div style={{ marginTop: '1rem', padding: '0.9rem 1rem', borderRadius: '0.65rem', background: 'var(--surface-muted, #f8fafc)', border: '1px solid var(--border-subtle, #e2e8f0)', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--text-muted, #64748b)' }}>
              <Clock size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '0.3rem' }} />
              Data limite calculada
            </span>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: '0.2rem' }}>{result.formatted}</div>
            <small style={{ color: result.diffDays <= 3 ? '#b91c1c' : 'var(--text-muted, #475569)' }}>
              {result.diffDays < 0
                ? `Prazo vencido há ${Math.abs(result.diffDays)} dia(s)`
                : result.diffDays === 0
                  ? 'Vence hoje!'
                  : `Faltam ${result.diffDays} dia(s) para o vencimento`}
            </small>
          </div>

          {canManage && (
            <form action={createCalendarEvent} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <input type="hidden" name="eventType" value="deadline" />
              <input type="hidden" name="startsAt" value={result.isoLocal} />
              <input type="hidden" name="description" value={`Prazo de ${days} dias (${mode === 'business' ? 'dias úteis' : 'dias corridos'}) iniciado em ${startDate}.`} />
              <input
                className="management-input"
                name="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={3}
                maxLength={180}
                style={{ minWidth: '220px' }}
                aria-label="Título do prazo"
              />
              <select className="management-input" name="caseId" value={caseId} onChange={(e) => setCaseId(e.target.value)} aria-label="Processo associado">
                <option value="">Sem processo</option>
                {cases.map((c) => <option key={c.id} value={c.id}>{c.reference}</option>)}
              </select>
              <button type="submit" className="button-primary">
                <CalendarPlus size={15} aria-hidden="true" /> Agendar prazo
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  )
}
