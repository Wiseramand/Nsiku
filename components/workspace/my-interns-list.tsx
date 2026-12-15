'use client'

import { Award, CalendarClock, GraduationCap } from 'lucide-react'
import { evaluateInternByPatrono } from '@/app/workspace/management-actions'

export type InternItem = {
  userId: string
  name: string
  email: string
  role: string
  barCardNumber: string | null
  internshipStartedAt: string | null
  internshipDurationMonths: number
  internshipEvaluationStatus: string
  internshipEvaluationNotes: string
}

const evalStatusLabels: Record<string, string> = {
  in_progress: 'Em curso',
  ready_for_evaluation: 'Pronto para avaliação',
  approved: 'Apto para transição',
  extended: 'Estágio prorrogado',
}

function computeProgress(startedAt: string | null, durationMonths: number) {
  if (!startedAt) return null
  const start = new Date(`${startedAt}T00:00:00`)
  if (Number.isNaN(start.getTime())) return null
  const transition = new Date(start)
  transition.setMonth(transition.getMonth() + durationMonths)
  const now = new Date()
  const totalMs = Math.max(1, transition.getTime() - start.getTime())
  const elapsedMs = Math.max(0, now.getTime() - start.getTime())
  const remainingDays = Math.ceil((transition.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  const elapsedMonths = Math.floor(elapsedMs / (1000 * 60 * 60 * 24 * 30.4375))
  const elapsedDays = Math.floor((elapsedMs % (1000 * 60 * 60 * 24 * 30.4375)) / (1000 * 60 * 60 * 24))
  const fmt = new Intl.DateTimeFormat('pt-AO', { day: '2-digit', month: 'short', year: 'numeric' })
  return {
    transitionFormatted: fmt.format(transition),
    elapsedLabel: `${elapsedMonths} ${elapsedMonths === 1 ? 'mês' : 'meses'} e ${elapsedDays} ${elapsedDays === 1 ? 'dia' : 'dias'}`,
    remainingLabel: remainingDays <= 0 ? 'Prazo concluído' : `Faltam ${Math.floor(remainingDays / 30)} meses e ${remainingDays % 30} dias`,
    readyForTransition: remainingDays <= 0,
    progressPct: Math.min(100, Math.max(0, Math.round((elapsedMs / totalMs) * 100))),
  }
}

export function MyInternsList({ interns }: { interns: InternItem[] }) {
  if (interns.length === 0) {
    return <p className="management-empty">Ainda não tem estagiários sob a sua orientação. Quando o escritório lhe atribuir um estagiário, ele aparece aqui com o prazo e a avaliação.</p>
  }
  return (
    <div className="member-list">
      {interns.map((intern) => {
        const progress = computeProgress(intern.internshipStartedAt, intern.internshipDurationMonths)
        const promoted = intern.role !== 'trainee_lawyer'
        return (
          <article className="member-card" key={intern.userId}>
            <header className="member-card-heading">
              <span className="user-avatar member-avatar">{intern.name.slice(0, 1).toUpperCase()}</span>
              <div className="member-identity"><strong>{intern.name}</strong><span>{intern.email}</span></div>
              <span className="management-status">{promoted ? 'ADVOGADO' : 'ESTAGIÁRIO'}</span>
            </header>

            <div className="intern-summary">
              <div className="intern-summary-head">
                <span><GraduationCap size={15} aria-hidden="true" /> Estágio{intern.barCardNumber ? ` · Cédula ${intern.barCardNumber}` : ''}</span>
                <span className="management-status">{evalStatusLabels[intern.internshipEvaluationStatus] ?? intern.internshipEvaluationStatus}</span>
              </div>
              {progress ? (
                <>
                  <div className="intern-progress" role="progressbar" aria-valuenow={progress.progressPct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress.progressPct}%` }} /></div>
                  <div className="intern-summary-meta">
                    <span><CalendarClock size={13} /> Decorrido: {progress.elapsedLabel}</span>
                    <span><Award size={13} /> Transição: {progress.transitionFormatted} ({progress.remainingLabel})</span>
                  </div>
                </>
              ) : (
                <p className="intern-summary-meta">Sem data de início registada. Peça ao administrador para a definir no perfil do estagiário.</p>
              )}
            </div>

            {promoted ? (
              <p className="permission-notice"><Award size={15} /> Estágio concluído — este membro já foi promovido a Advogado associado.</p>
            ) : (
              <form action={evaluateInternByPatrono} className="member-edit-form">
                <input type="hidden" name="internUserId" value={intern.userId} />
                <div className="member-field-grid">
                  <label className="management-label">
                    Avaliação do estágio
                    <select className="management-input" name="internshipEvaluationStatus" defaultValue={intern.internshipEvaluationStatus}>
                      <option value="in_progress">Em curso</option>
                      <option value="ready_for_evaluation">Pronto para avaliação</option>
                      <option value="approved">Apto para transição (Advogado)</option>
                      <option value="extended">Prorrogado</option>
                    </select>
                  </label>
                </div>
                <label className="management-label" style={{ marginTop: '0.5rem' }}>
                  Notas de avaliação
                  <textarea className="management-input management-textarea" name="internshipEvaluationNotes" rows={2} maxLength={1000} defaultValue={intern.internshipEvaluationNotes} placeholder="Desempenho, audiências acompanhadas e parecer final..." />
                </label>
                {progress?.readyForTransition && (
                  <p className="invite-role-hint">Prazo concluído. Ao marcar &ldquo;Apto para transição&rdquo; e guardar, o estagiário é promovido automaticamente a Advogado.</p>
                )}
                <div className="member-form-footer">
                  <button className="button-primary management-submit" type="submit">Guardar avaliação</button>
                </div>
              </form>
            )}
          </article>
        )
      })}
    </div>
  )
}