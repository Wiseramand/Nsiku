'use client'

import { useMemo, useState } from 'react'
import { Award, CalendarClock, Filter, GraduationCap, UserCheck } from 'lucide-react'
import { updateMemberProfile } from '@/app/workspace/management-actions'

export type MemberItem = {
  userId: string
  name: string
  email: string
  role: string
  status: string
  positionId: string | null
  supervisorUserId: string | null
  patronoUserId: string | null
  barCardNumber: string | null
  barCardIssuedAt: string | null
  internshipStartedAt: string | null
  internshipDurationMonths: number
  internshipEvaluationStatus: string
  internshipEvaluationNotes: string
  departmentIds: string[]
  primaryDepartmentId: string | null
}

type RoleOption = { id: string; code: string; name: string }
type DepartmentOption = { id: string; name: string; status: string }
type PositionOption = { id: string; title: string; status: string }

const evalStatusLabels: Record<string, string> = {
  in_progress: 'Em curso',
  ready_for_evaluation: 'Pronto para avaliação',
  approved: 'Apto para transição',
  extended: 'Estágio prorrogado',
}

function isInternMember(member: MemberItem, roles: RoleOption[]) {
  if (member.role === 'trainee_lawyer') return true
  const roleName = roles.find((r) => r.code === member.role)?.name ?? ''
  return roleName.toLocaleLowerCase('pt-AO').includes('estagi') || Boolean(member.patronoUserId) || Boolean(member.barCardIssuedAt)
}

function computeInternshipProgress(issuedAt: string | null, durationMonths: number) {
  if (!issuedAt) return null
  const start = new Date(`${issuedAt}T00:00:00`)
  if (Number.isNaN(start.getTime())) return null

  const transitionDate = new Date(start)
  transitionDate.setMonth(transitionDate.getMonth() + durationMonths)

  const now = new Date()
  const totalMs = Math.max(1, transitionDate.getTime() - start.getTime())
  const elapsedMs = Math.max(0, now.getTime() - start.getTime())
  const remainingMs = transitionDate.getTime() - now.getTime()

  const elapsedMonths = Math.floor(elapsedMs / (1000 * 60 * 60 * 24 * 30.4375))
  const elapsedDays = Math.floor((elapsedMs % (1000 * 60 * 60 * 24 * 30.4375)) / (1000 * 60 * 60 * 24))
  const remainingDaysTotal = Math.ceil(remainingMs / (1000 * 60 * 60 * 24))
  const progressPct = Math.min(100, Math.max(0, Math.round((elapsedMs / totalMs) * 100)))

  const fmt = new Intl.DateTimeFormat('pt-AO', { day: '2-digit', month: 'short', year: 'numeric' })

  return {
    transitionFormatted: fmt.format(transitionDate),
    elapsedLabel: `${elapsedMonths} ${elapsedMonths === 1 ? 'mês' : 'meses'} e ${elapsedDays} ${elapsedDays === 1 ? 'dia' : 'dias'}`,
    remainingLabel: remainingDaysTotal <= 0
      ? 'Prazo concluído — pronto para transição para Advogado'
      : `Faltam ${Math.floor(remainingDaysTotal / 30)} meses e ${remainingDaysTotal % 30} dias`,
    readyForTransition: remainingDaysTotal <= 0,
    progressPct,
  }
}

export function MembersInteractiveList({
  members,
  roles,
  departments,
  positions,
  canManage,
  canManageRoles,
  canReadDepartments,
  canReadPositions,
}: {
  members: MemberItem[]
  roles: RoleOption[]
  departments: DepartmentOption[]
  positions: PositionOption[]
  canManage: boolean
  canManageRoles: boolean
  canReadDepartments: boolean
  canReadPositions: boolean
}) {
  const [viewFilter, setViewFilter] = useState<'all' | 'interns'>('all')
  const [patronoFilter, setPatronoFilter] = useState<string>('')
  const [expandedInternIds, setExpandedInternIds] = useState<Record<string, boolean>>({})

  const internCountsByPatrono = useMemo(() => {
    const counts = new Map<string, number>()
    for (const m of members) {
      if (m.patronoUserId) {
        counts.set(m.patronoUserId, (counts.get(m.patronoUserId) ?? 0) + 1)
      }
    }
    return counts
  }, [members])

  const totalInterns = useMemo(
    () => members.filter((m) => isInternMember(m, roles)).length,
    [members, roles],
  )

  const patronoCandidates = useMemo(
    () => members.filter((m) => m.status === 'active' && m.role !== 'trainee_lawyer'),
    [members],
  )

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      if (patronoFilter) {
        return m.patronoUserId === patronoFilter
      }
      if (viewFilter === 'interns') {
        return isInternMember(m, roles)
      }
      return true
    })
  }, [members, patronoFilter, viewFilter, roles])

  const selectedPatronoName = patronoFilter
    ? members.find((m) => m.userId === patronoFilter)?.name ?? 'Patrono'
    : null

  return (
    <>
      <div className="management-filter-bar" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', marginBottom: '1rem', padding: '0.85rem 1rem', borderRadius: '0.75rem', border: '1px solid var(--border-subtle, #e2e8f0)', background: 'var(--surface-muted, #f8fafc)' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', fontWeight: 600 }}>
          <Filter size={15} aria-hidden="true" /> Filtrar equipa:
        </span>
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={viewFilter === 'all' && !patronoFilter ? 'button-primary' : 'button-secondary'}
            onClick={() => { setViewFilter('all'); setPatronoFilter('') }}
          >
            Todos ({members.length})
          </button>
          <button
            type="button"
            className={viewFilter === 'interns' && !patronoFilter ? 'button-primary' : 'button-secondary'}
            onClick={() => { setViewFilter('interns'); setPatronoFilter('') }}
          >
            <GraduationCap size={14} aria-hidden="true" /> Estagiários ({totalInterns})
          </button>
        </div>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', marginLeft: 'auto', fontSize: '0.84rem' }}>
          <span>Por Patrono:</span>
          <select
            className="management-input"
            style={{ minWidth: '220px' }}
            value={patronoFilter}
            onChange={(e) => {
              setPatronoFilter(e.target.value)
              if (e.target.value) setViewFilter('interns')
            }}
          >
            <option value="">Todos os patronos</option>
            {patronoCandidates.map((p) => {
              const count = internCountsByPatrono.get(p.userId) ?? 0
              return (
                <option key={p.userId} value={p.userId}>
                  {p.name} ({count} {count === 1 ? 'estagiário' : 'estagiários'})
                </option>
              )
            })}
          </select>
        </label>
      </div>

      {selectedPatronoName && (
        <p className="permission-notice" style={{ marginBottom: '1rem' }}>
          <UserCheck size={15} /> A mostrar <strong>{filteredMembers.length}</strong> {filteredMembers.length === 1 ? 'estagiário' : 'estagiários'} sob orientação de <strong>{selectedPatronoName}</strong>.
        </p>
      )}

      <div className="member-list">
        {filteredMembers.length === 0 ? (
          <p className="management-empty">
            {members.length === 0 ? 'Ainda não existem membros neste escritório.' : 'Nenhum membro corresponde ao filtro selecionado.'}
          </p>
        ) : (
          filteredMembers.map((member) => {
            const intern = isInternMember(member, roles)
            const showInternSection = intern || Boolean(expandedInternIds[member.userId])
            const progress = computeInternshipProgress(member.internshipStartedAt ?? member.barCardIssuedAt, member.internshipDurationMonths)
            const patronoName = member.patronoUserId ? members.find((m) => m.userId === member.patronoUserId)?.name : null

            return (
              <article className="member-card" key={member.userId}>
                <header className="member-card-heading">
                  <span className="user-avatar member-avatar">{member.name.slice(0, 1).toUpperCase()}</span>
                  <div className="member-identity">
                    <strong>{member.name}</strong>
                    <span>{member.email}</span>
                  </div>
                  <span className={`management-status${member.status === 'inactive' ? ' management-status--inactive' : ''}`}>
                    {member.status === 'active' ? 'ATIVO' : 'INATIVO'}
                  </span>
                </header>

                {intern && (
                  <div style={{ margin: '0.75rem 0', padding: '0.75rem 0.9rem', borderRadius: '0.6rem', background: 'var(--surface-muted, #f8fafc)', border: '1px solid var(--border-subtle, #e2e8f0)', fontSize: '0.84rem' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600 }}>
                        <GraduationCap size={15} aria-hidden="true" />
                        Estágio &amp; Cédula
                        {member.barCardNumber ? ` · Cédula ${member.barCardNumber}` : ''}
                      </span>
                      <span className="management-status">
                        {evalStatusLabels[member.internshipEvaluationStatus] ?? member.internshipEvaluationStatus}
                      </span>
                    </div>
                    <div style={{ marginTop: '0.45rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', color: 'var(--text-muted, #475569)' }}>
                      <span><strong>Patrono:</strong> {patronoName ?? 'Não atribuído'}</span>
                      {progress ? (
                        <>
                          <span><CalendarClock size={13} style={{ display: 'inline', verticalAlign: 'middle' }} /> <strong>Tempo decorrido:</strong> {progress.elapsedLabel}</span>
                          <span><Award size={13} style={{ display: 'inline', verticalAlign: 'middle' }} /> <strong>Transição prevista:</strong> {progress.transitionFormatted} ({progress.remainingLabel})</span>
                        </>
                      ) : (
                        <span>Informe a data de início do estágio para calcular a transição para Advogado.</span>
                      )}
                    </div>
                  </div>
                )}

                {canManage ? (
                  <form action={updateMemberProfile} className="member-edit-form">
                    <input type="hidden" name="userId" value={member.userId} />
                    {!canManageRoles && <input type="hidden" name="roleCode" value={member.role} />}
                    {!canReadPositions && <input type="hidden" name="positionId" value={member.positionId ?? ''} />}
                    <div className="member-field-grid">
                      {canManageRoles && (
                        <label className="management-label">
                          Papel de acesso
                          <select className="management-input" name="roleCode" defaultValue={member.role} required>
                            {roles.map((role) => (
                              <option key={role.id} value={role.code}>{role.name}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      {canReadPositions && (
                        <label className="management-label">
                          Cargo profissional
                          <select className="management-input" name="positionId" defaultValue={member.positionId ?? ''}>
                            <option value="">Sem cargo atribuído</option>
                            {positions.filter((position) => position.status === 'active').map((position) => (
                              <option key={position.id} value={position.id}>{position.title}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className="management-label">
                        Supervisor
                        <select className="management-input" name="supervisorUserId" defaultValue={member.supervisorUserId ?? ''}>
                          <option value="">Sem supervisor</option>
                          {members.filter((candidate) => candidate.userId !== member.userId && candidate.status === 'active').map((candidate) => (
                            <option key={candidate.userId} value={candidate.userId}>{candidate.name}</option>
                          ))}
                        </select>
                      </label>
                      <label className="management-label">
                        Estado
                        <select className="management-input" name="status" defaultValue={member.status}>
                          <option value="active">Ativo</option>
                          <option value="inactive">Inativo</option>
                        </select>
                      </label>
                    </div>

                    {showInternSection ? (
                      <fieldset className="member-department-fieldset" style={{ marginTop: '0.75rem' }}>
                        <legend>Estágio, Cédula e Patrono</legend>
                        <div className="member-field-grid">
                          <label className="management-label">
                            Patrono (Advogado orientador)
                            <select className="management-input" name="patronoUserId" defaultValue={member.patronoUserId ?? ''}>
                              <option value="">Sem patrono atribuído</option>
                              {members.filter((candidate) => candidate.userId !== member.userId && candidate.status === 'active').map((candidate) => (
                                <option key={candidate.userId} value={candidate.userId}>{candidate.name}</option>
                              ))}
                            </select>
                          </label>
                          <label className="management-label">
                            N.º da Cédula
                            <input className="management-input" name="barCardNumber" maxLength={60} defaultValue={member.barCardNumber ?? ''} placeholder="Ex.: OAA-EST-1234" />
                          </label>
                          <label className="management-label">
                            Início do estágio
                            <input className="management-input" type="date" name="internshipStartedAt" defaultValue={member.internshipStartedAt ?? ''} />
                          </label>
                          <label className="management-label">
                            Data em que recebeu a cédula
                            <input className="management-input" type="date" name="barCardIssuedAt" defaultValue={member.barCardIssuedAt ?? ''} />
                          </label>
                          <label className="management-label">
                            Duração do estágio (meses)
                            <input className="management-input" type="number" min={6} max={60} name="internshipDurationMonths" defaultValue={member.internshipDurationMonths} />
                          </label>
                          <label className="management-label">
                            Avaliação do estágio
                            <select className="management-input" name="internshipEvaluationStatus" defaultValue={member.internshipEvaluationStatus}>
                              <option value="in_progress">Em curso</option>
                              <option value="ready_for_evaluation">Pronto para avaliação</option>
                              <option value="approved">Apto para transição (Advogado)</option>
                              <option value="extended">Prorrogado</option>
                            </select>
                          </label>
                        </div>
                        <label className="management-label" style={{ marginTop: '0.5rem' }}>
                          Notas de avaliação do patrono
                          <textarea className="management-input management-textarea" name="internshipEvaluationNotes" rows={2} maxLength={1000} defaultValue={member.internshipEvaluationNotes} placeholder="Observações de desempenho, audiências acompanhadas e parecer do patrono..." />
                        </label>
                      </fieldset>
                    ) : (
                      <div style={{ marginTop: '0.5rem' }}>
                        <button
                          type="button"
                          className="button-secondary"
                          onClick={() => setExpandedInternIds((prev) => ({ ...prev, [member.userId]: true }))}
                        >
                          <GraduationCap size={14} aria-hidden="true" /> Configurar dados de estágio / cédula
                        </button>
                      </div>
                    )}

                    {canReadDepartments && (
                      <>
                        <input type="hidden" name="departmentAssignmentsEditable" value="1" />
                        <fieldset className="member-department-fieldset">
                          <legend>Departamentos</legend>
                          {departments.filter((department) => department.status === 'active').length === 0 ? (
                            <p className="management-empty">Crie um departamento antes de associar a equipa.</p>
                          ) : (
                            <div className="department-checkboxes">
                              {departments.filter((department) => department.status === 'active').map((department) => (
                                <label key={department.id} className="department-checkbox">
                                  <input type="checkbox" name="departmentId" value={department.id} defaultChecked={member.departmentIds.includes(department.id)} />
                                  <span>{department.name}</span>
                                </label>
                              ))}
                            </div>
                          )}
                        </fieldset>
                        <div className="member-form-footer">
                          <label className="management-label management-label--compact">
                            Departamento principal
                            <select className="management-input" name="primaryDepartmentId" defaultValue={member.primaryDepartmentId ?? ''}>
                              <option value="">Nenhum</option>
                              {departments.filter((department) => department.status === 'active').map((department) => (
                                <option key={department.id} value={department.id}>{department.name}</option>
                              ))}
                            </select>
                          </label>
                          <button className="button-primary management-submit" type="submit">Guardar perfil</button>
                        </div>
                      </>
                    )}
                    {!canReadDepartments && (
                      <div className="member-form-footer">
                        <p className="member-security-note">A associação a departamentos não está disponível para o seu papel.</p>
                        <button className="button-primary management-submit" type="submit">Guardar perfil</button>
                      </div>
                    )}
                    <p className="member-security-note">O último administrador ativo mantém sempre o acesso ao escritório.</p>
                  </form>
                ) : (
                  <div className="member-read-summary">
                    <span>{roles.find((role) => role.code === member.role)?.name ?? member.role}</span>
                    <span>{departments.filter((department) => member.departmentIds.includes(department.id)).map((department) => department.name).join(' · ') || 'Sem departamento atribuído'}</span>
                  </div>
                )}
              </article>
            )
          })
        )}
      </div>
    </>
  )
}
