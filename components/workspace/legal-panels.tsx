import { CalendarDays, Check, CircleAlert, FileText, Plus, ShieldCheck, Trash2, UsersRound } from 'lucide-react'
import { createCalendarEvent, createCase, createClient, deleteClient, generateCaseSummary, updateCalendarEventStatus, updateCaseSchedule, updateCaseStatus, updateClient } from '@/app/workspace/legal/actions'

export type ClientRecord = {
  id: string
  fullName: string
  clientType: string
  nif: string | null
  email: string | null
  phone: string | null
  address: string | null
  status: string
  notes: string
  createdAt: Date
}

export type CaseRecord = {
  id: string
  caseReference: string
  title: string
  clientId: string
  clientName: string
  courtCaseNumber: string | null
  opposingParty: string | null
  courtName: string | null
  areaOfLaw: string
  caseType: string
  assignedLawyerId: string | null
  assignedLawyerName: string | null
  status: string
  description: string
  openedAt: string
  nextHearingAt: Date | null
  nextDeadlineAt: Date | null
  createdAt: Date
  canUpdate: boolean
  members: { id: string; name: string; role: string }[]
  events: { id: string; title: string; description: string; eventAt: Date; eventType: string }[]
}

export type CalendarRecord = {
  id: string
  eventType: string
  title: string
  description: string
  startsAt: Date
  endsAt: Date | null
  allDay: boolean
  caseId: string | null
  caseReference: string | null
  clientId: string | null
  clientName: string | null
  assignedUserId: string | null
  assignedUserName: string | null
  location: string | null
  status: string
}

export type MemberOption = { id: string; name: string }

const dateTime = (date: Date | null, includeTime = false) => date
  ? new Intl.DateTimeFormat('pt-AO', includeTime ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
  : 'Não definido'

const localInput = (date: Date | null) => {
  if (!date) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`
}

const clientStatusLabel: Record<string, string> = { active: 'ATIVO', inactive: 'INATIVO', suspended: 'SUSPENSO' }
const caseStatus: Record<string, string> = { open: 'Em curso', on_hold: 'Suspenso', closed: 'Encerrado' }
const eventType: Record<string, string> = { hearing: 'Audiência', meeting: 'Reunião', deadline: 'Prazo', appointment: 'Atendimento', reminder: 'Lembrete' }
const resultCopy: Record<string, string> = {
  'client-created': 'Cliente registado no espaço do escritório.',
  'client-updated': 'Dados do cliente atualizados.',
  'client-deleted': 'Cadastro do cliente excluído do escritório.',
  'client-has-records': 'Não foi possível excluir: o cliente tem processos, documentos, eventos ou registos financeiros associados. Altere o estado para Inativo ou Suspenso.',
  'case-created': 'Processo aberto e associado à equipa responsável.',
  'case-updated': 'Estado do processo atualizado e registado na cronologia.',
  'schedule-updated': 'Prazos e audiências do processo atualizados.',
  'summary-generated': 'Resumo do processo gerado e adicionado à cronologia.',
  'summary-failed': 'Não foi possível gerar o resumo. Tente novamente dentro de momentos.',
  'ai-not-configured': 'O resumo com IA ainda não está configurado neste ambiente. Defina AI_GATEWAY_API_KEY para ativar.',
  'ai-quota-exceeded': 'Atingiu o limite mensal de análises IA do seu plano. Melhore o plano ou aguarde pelo próximo mês.',
  'event-created': 'Evento adicionado à agenda do escritório.',
  'event-updated': 'Estado do evento atualizado.',
  invalid: 'Verifique os campos obrigatórios e tente novamente.',
  error: 'Não foi possível guardar o cliente.',
  'case-error': 'Não foi possível abrir o processo. Confirme referência, cliente e membros da equipa.',
  'case-unavailable': 'O processo não está disponível para o seu perfil.',
  'event-error': 'Não foi possível guardar o evento. Confirme o processo e os dados selecionados.',
}

export function LegalResult({ result }: { result?: string }) {
  if (!result || !resultCopy[result]) return null
  const error = ['invalid', 'error', 'client-has-records', 'case-error', 'case-unavailable', 'event-error', 'summary-failed'].includes(result)
  const Icon = error ? CircleAlert : Check
  return <p className={`management-result${error ? ' management-result--error' : ''}`} role="status"><Icon size={15} />{resultCopy[result]}</p>
}

export function ClientsPanel({ clients, result, canManage }: { clients: ClientRecord[]; result?: string; canManage: boolean }) {
  return <>
    <LegalResult result={result} />
    <div className="legal-summary-row"><div><span className="legal-summary-icon"><UsersRound aria-hidden="true" /></span><span><strong>{clients.length}</strong><small>registos visíveis neste escritório</small></span></div><p><ShieldCheck aria-hidden="true" /> Dados limitados ao tenant atual</p></div>
    <div className="management-grid management-grid--two legal-grid">
      {canManage && <section className="management-card" aria-labelledby="client-create-heading">
        <div className="management-card-heading"><div><span className="management-card-kicker">RELAÇÃO COM CLIENTES</span><h2 id="client-create-heading">Novo cliente</h2></div><span className="legal-heading-icon"><Plus aria-hidden="true" /></span></div>
        <p className="management-intro">Registe os dados essenciais para associar o cliente aos seus processos.</p>
        <form action={createClient} className="management-form">
          <label className="management-label">Nome completo ou denominação<input className="management-input" name="fullName" minLength={2} maxLength={160} required placeholder="Ex.: Ana Manuel ou Kiala Comércio, Lda." /></label>
          <div className="legal-form-grid"><label className="management-label">Tipo<select className="management-input" name="clientType" defaultValue="individual"><option value="individual">Pessoa singular</option><option value="company">Pessoa coletiva</option></select></label><label className="management-label">Telefone <span className="optional-label">OPCIONAL</span><input className="management-input" name="phone" type="tel" maxLength={50} /></label></div>
          <label className="management-label">E-mail <span className="optional-label">OPCIONAL</span><input className="management-input" name="email" type="email" maxLength={254} /></label>
          <details className="form-advanced">
            <summary><Plus size={14} aria-hidden="true" /> Mais opções <span className="optional-label">NIF, MORADA, NOTAS</span></summary>
            <div className="form-advanced-body">
              <label className="management-label">NIF <span className="optional-label">OPCIONAL</span><input className="management-input" name="nif" maxLength={40} /></label>
              <label className="management-label">Morada <span className="optional-label">OPCIONAL</span><input className="management-input" name="address" maxLength={400} /></label>
              <label className="management-label">Notas internas <span className="optional-label">OPCIONAL</span><textarea className="management-input management-textarea" name="notes" maxLength={1500} rows={3} /></label>
            </div>
          </details>
          <button className="button-primary management-submit" type="submit">Registar cliente</button>
        </form>
      </section>}
      <section className="management-card" aria-labelledby="client-list-heading">
        <div className="management-card-heading"><div><span className="management-card-kicker">CARTEIRA DO ESCRITÓRIO</span><h2 id="client-list-heading">Clientes</h2></div><span className="management-count">{clients.length.toString().padStart(2, '0')}</span></div>
        <p className="management-intro">Os dados são partilhados apenas com utilizadores autorizados deste escritório.</p>
        <div className="management-record-list">
          {!clients.length ? <p className="management-empty">Ainda não há clientes registados. Adicione o primeiro para abrir um processo.</p> : clients.map((client) => <article className="management-record legal-record" key={client.id}>
            {canManage ? <form action={updateClient} className="management-record-form"><input type="hidden" name="clientId" value={client.id} />
              <div className="management-record-top"><strong>{client.fullName}</strong><span className={`management-status${client.status !== 'active' ? ' management-status--inactive' : ''}`}>{clientStatusLabel[client.status] ?? client.status.toUpperCase()}</span></div>
              <div className="legal-form-grid"><label className="management-label">Nome<input className="management-input" name="fullName" defaultValue={client.fullName} maxLength={160} required /></label><label className="management-label">NIF<input className="management-input" name="nif" defaultValue={client.nif ?? ''} maxLength={40} /></label></div>
              <div className="legal-form-grid"><label className="management-label">E-mail<input className="management-input" type="email" name="email" defaultValue={client.email ?? ''} maxLength={254} /></label><label className="management-label">Telefone<input className="management-input" name="phone" defaultValue={client.phone ?? ''} maxLength={50} /></label></div>
              <label className="management-label">Notas<textarea className="management-input management-textarea" name="notes" defaultValue={client.notes} maxLength={1500} rows={2} /></label>
              <div className="management-form-footer"><label className="management-label management-label--compact">Estado<select className="management-input" name="status" defaultValue={client.status}><option value="active">Ativo</option><option value="inactive">Inativo</option><option value="suspended">Suspenso</option></select></label><div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}><button className="button-secondary" type="submit">Guardar alterações</button><button className="button-secondary" type="submit" formAction={deleteClient} formNoValidate title="Excluir cadastro do cliente"><Trash2 size={14} aria-hidden="true" /> Excluir</button></div></div>
            </form> : <div className="management-record-read"><div className="management-record-top"><strong>{client.fullName}</strong><span className={`management-status${client.status !== 'active' ? ' management-status--inactive' : ''}`}>{clientStatusLabel[client.status] ?? client.status.toUpperCase()}</span></div><p>{client.clientType === 'company' ? 'Pessoa coletiva' : 'Pessoa singular'}{client.nif ? ` · NIF ${client.nif}` : ''}</p><p>{[client.email, client.phone].filter(Boolean).join(' · ') || 'Sem contactos registados.'}</p></div>}
          </article>)}
        </div>
      </section>
    </div>
  </>
}

export function CasesPanel({ cases, clients, members, result, canCreate }: { cases: CaseRecord[]; clients: { id: string; name: string }[]; members: MemberOption[]; result?: string; canCreate: boolean }) {
  return <>
    <LegalResult result={result} />
    <div className="legal-summary-row"><div><span className="legal-summary-icon"><FileText aria-hidden="true" /></span><span><strong>{cases.filter((item) => item.status === 'open').length}</strong><small>processos em curso visíveis para si</small></span></div><p><ShieldCheck aria-hidden="true" /> Advogados veem apenas os casos atribuídos</p></div>
    <div className="management-grid management-grid--two legal-grid">
      {canCreate && <section className="management-card" aria-labelledby="case-create-heading">
        <div className="management-card-heading"><div><span className="management-card-kicker">CONTENCIOSO E CONSULTORIA</span><h2 id="case-create-heading">Abrir processo</h2></div><span className="legal-heading-icon"><Plus aria-hidden="true" /></span></div>
        <p className="management-intro">Associe um cliente, defina a área e encaminhe a responsabilidade à equipa.</p>
        <form action={createCase} className="management-form">
          <div className="legal-form-grid"><label className="management-label">Referência interna<input className="management-input" name="caseReference" maxLength={80} required placeholder="Ex.: NS-2026/014" /></label><label className="management-label">Cliente<select className="management-input" name="clientId" defaultValue="" required><option value="" disabled>Selecione um cliente</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label></div>
          <label className="management-label">Título do processo<input className="management-input" name="title" minLength={3} maxLength={180} required placeholder="Ex.: Cobrança comercial" /></label>
          <div className="legal-form-grid"><label className="management-label">Área do direito<input className="management-input" name="areaOfLaw" maxLength={80} required placeholder="Ex.: Direito civil" /></label><label className="management-label">Natureza<select className="management-input" name="caseType" defaultValue="civil"><option value="civil">Civil</option><option value="criminal">Criminal</option><option value="commercial">Comercial</option><option value="labour">Laboral</option><option value="administrative">Administrativo</option><option value="family">Família</option><option value="other">Outro</option></select></label></div>
          <div className="legal-form-grid"><label className="management-label">Advogado responsável<select className="management-input" name="assignedLawyerId" defaultValue=""><option value="">Atribuir mais tarde</option>{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label><label className="management-label">Data de abertura<input className="management-input" name="openedAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /></label></div>
          <details className="form-advanced">
            <summary><Plus size={14} aria-hidden="true" /> Mais opções <span className="optional-label">TRIBUNAL, PRAZOS, COLABORADORES</span></summary>
            <div className="form-advanced-body">
              <div className="legal-form-grid"><label className="management-label">N.º judicial <span className="optional-label">OPCIONAL</span><input className="management-input" name="courtCaseNumber" maxLength={100} /></label><label className="management-label">Tribunal <span className="optional-label">OPCIONAL</span><input className="management-input" name="courtName" maxLength={160} /></label></div>
              <label className="management-label">Parte contrária <span className="optional-label">OPCIONAL</span><input className="management-input" name="opposingParty" maxLength={160} /></label>
              <div className="legal-form-grid"><label className="management-label">Próxima audiência<input className="management-input" name="nextHearingAt" type="datetime-local" /></label><label className="management-label">Próximo prazo<input className="management-input" name="nextDeadlineAt" type="datetime-local" /></label></div>
              {members.length > 1 && <label className="management-label">Colaboradores <span className="optional-label">OPCIONAL · CTRL/CMD PARA SELECIONAR VÁRIOS</span><select className="management-input legal-multi-select" name="collaborator" multiple size={Math.min(members.length, 4)}>{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>}
              <label className="management-label">Descrição<textarea className="management-input management-textarea" name="description" maxLength={3000} rows={3} /></label>
            </div>
          </details>
          <button className="button-primary management-submit" type="submit">Criar processo</button>
        </form>
      </section>}
      <section className="management-card" aria-labelledby="case-list-heading">
        <div className="management-card-heading"><div><span className="management-card-kicker">PAINEL JURÍDICO</span><h2 id="case-list-heading">Processos</h2></div><span className="management-count">{cases.length.toString().padStart(2, '0')}</span></div>
        <p className="management-intro">Cada alteração de estado é incluída na cronologia e no registo de auditoria.</p>
        <div className="management-record-list">
          {!cases.length ? <p className="management-empty">Não há processos disponíveis para o seu perfil. Abra um processo ou peça para ser associado como colaborador.</p> : cases.map((item) => <article className="management-record legal-record" key={item.id}>
            <div className="legal-case-heading"><div><span className="management-code">{item.caseReference}</span><h3>{item.title}</h3></div><span className={`legal-case-status legal-case-status--${item.status}`}>{caseStatus[item.status] ?? item.status}</span></div>
            <dl className="legal-detail-grid"><div><dt>Cliente</dt><dd>{item.clientName}</dd></div><div><dt>Responsável</dt><dd>{item.assignedLawyerName ?? 'Por atribuir'}</dd></div><div><dt>Área</dt><dd>{item.areaOfLaw}</dd></div><div><dt>Tribunal</dt><dd>{item.courtName ?? 'Não indicado'}</dd></div></dl>
            {(item.nextHearingAt || item.nextDeadlineAt) && <div className="legal-dates">{item.nextHearingAt && <span><CalendarDays aria-hidden="true" /> Audiência · {dateTime(item.nextHearingAt, true)}</span>}{item.nextDeadlineAt && <span><CalendarDays aria-hidden="true" /> Prazo · {dateTime(item.nextDeadlineAt, true)}</span>}</div>}
            {item.description && <p className="legal-description">{item.description}</p>}
            {item.members.length > 0 && <p className="legal-collaborators"><UsersRound aria-hidden="true" /> {item.members.map(({ name }) => name).join(' · ')}</p>}
            <details className="legal-timeline"><summary>Cronologia do processo <span>{item.events.length} registos</span></summary><ol>{item.events.map((event) => <li key={event.id}><span className="legal-timeline-dot" /><div><strong>{event.title}</strong><small>{dateTime(event.eventAt, true)}</small>{event.description && <p>{event.description}</p>}</div></li>)}{!item.events.length && <li className="legal-no-events">Sem eventos registados.</li>}</ol></details>
            {item.canUpdate && <form action={updateCaseStatus} className="legal-status-form"><input type="hidden" name="caseId" value={item.id} /><label className="management-label">Estado<select className="management-input" name="status" defaultValue={item.status}><option value="open">Em curso</option><option value="on_hold">Suspenso</option><option value="closed">Encerrado</option></select></label><button className="button-secondary" type="submit">Atualizar estado</button></form>}
            {item.canUpdate && <details className="form-advanced legal-schedule-edit"><summary><CalendarDays size={14} aria-hidden="true" /> Editar prazos e audiências</summary><form action={updateCaseSchedule} className="form-advanced-body"><input type="hidden" name="caseId" value={item.id} /><div className="legal-form-grid"><label className="management-label">Próxima audiência<input className="management-input" name="nextHearingAt" type="datetime-local" defaultValue={localInput(item.nextHearingAt)} /></label><label className="management-label">Próximo prazo<input className="management-input" name="nextDeadlineAt" type="datetime-local" defaultValue={localInput(item.nextDeadlineAt)} /></label></div><button className="button-secondary" type="submit">Guardar datas</button></form></details>}
            {item.canUpdate && <form action={generateCaseSummary} className="legal-summary-form"><input type="hidden" name="caseId" value={item.id} /><button className="button-secondary" type="submit"><FileText size={14} aria-hidden="true" /> Gerar resumo (IA)</button><small>Resumo executivo na cronologia · pode demorar alguns segundos.</small></form>}
          </article>)}
        </div>
      </section>
    </div>
  </>
}

export function CalendarPanel({ events, cases, clients, members, result, canManage }: { events: CalendarRecord[]; cases: { id: string; reference: string; title: string }[]; clients: { id: string; name: string }[]; members: MemberOption[]; result?: string; canManage: boolean }) {
  return <>
    <LegalResult result={result} />
    <div className="legal-summary-row"><div><span className="legal-summary-icon"><CalendarDays aria-hidden="true" /></span><span><strong>{events.filter((event) => event.status === 'scheduled').length}</strong><small>eventos agendados</small></span></div><p><ShieldCheck aria-hidden="true" /> Audiências, reuniões e prazos num só lugar</p></div>
    <div className="management-grid management-grid--two legal-grid">
      {canManage && <section className="management-card" aria-labelledby="calendar-create-heading">
        <div className="management-card-heading"><div><span className="management-card-kicker">AGENDA DO ESCRITÓRIO</span><h2 id="calendar-create-heading">Novo evento</h2></div><span className="legal-heading-icon"><Plus aria-hidden="true" /></span></div>
        <p className="management-intro">Registe compromissos e associe-os ao processo, cliente ou responsável.</p>
        <form action={createCalendarEvent} className="management-form">
          <label className="management-label">Título<input className="management-input" name="title" minLength={3} maxLength={180} required placeholder="Ex.: Audiência de julgamento" /></label>
          <div className="legal-form-grid"><label className="management-label">Tipo<select className="management-input" name="eventType" defaultValue="hearing"><option value="hearing">Audiência</option><option value="meeting">Reunião</option><option value="deadline">Prazo</option><option value="appointment">Atendimento</option><option value="reminder">Lembrete</option></select></label><label className="management-label">Início<input className="management-input" name="startsAt" type="datetime-local" required /></label></div>
          <details className="form-advanced">
            <summary><Plus size={14} aria-hidden="true" /> Mais opções <span className="optional-label">PROCESSO, RESPONSÁVEL, LOCAL</span></summary>
            <div className="form-advanced-body">
              <label className="management-label">Fim <span className="optional-label">OPCIONAL</span><input className="management-input" name="endsAt" type="datetime-local" /></label>
              <label className="management-label">Processo <span className="optional-label">OPCIONAL · APENAS PROCESSOS AUTORIZADOS</span><select className="management-input" name="caseId" defaultValue=""><option value="">Sem processo associado</option>{cases.map((item) => <option key={item.id} value={item.id}>{item.reference} · {item.title}</option>)}</select></label>
              <div className="legal-form-grid"><label className="management-label">Cliente<select className="management-input" name="clientId" defaultValue=""><option value="">Sem cliente associado</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label><label className="management-label">Responsável<select className="management-input" name="assignedUserId" defaultValue=""><option value="">Sem responsável</option>{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label></div>
              <label className="management-label">Local <span className="optional-label">OPCIONAL</span><input className="management-input" name="location" maxLength={180} placeholder="Ex.: Tribunal da Comarca de Luanda" /></label>
              <label className="management-label">Descrição <span className="optional-label">OPCIONAL</span><textarea className="management-input management-textarea" name="description" maxLength={1500} rows={3} /></label>
              <label className="legal-checkbox"><input type="checkbox" name="allDay" /> Evento de dia inteiro</label>
            </div>
          </details>
          <button className="button-primary management-submit" type="submit">Adicionar à agenda</button>
        </form>
      </section>}
      <section className="management-card" aria-labelledby="calendar-list-heading">
        <div className="management-card-heading"><div><span className="management-card-kicker">PRÓXIMOS COMPROMISSOS</span><h2 id="calendar-list-heading">Agenda jurídica</h2></div><span className="management-count">{events.length.toString().padStart(2, '0')}</span></div>
        <p className="management-intro">Ordenada por data para facilitar o acompanhamento de audiências e prazos.</p>
        <div className="management-record-list">
          {!events.length ? <p className="management-empty">A agenda está vazia. Registe uma audiência, reunião ou prazo importante.</p> : events.map((event) => <article className="management-record legal-event-card" key={event.id}>
            <div className="legal-event-date"><span>{event.allDay ? 'DIA INTEIRO' : eventType[event.eventType] ?? event.eventType}</span><strong>{dateTime(event.startsAt, !event.allDay)}</strong>{event.endsAt && <small>Até {dateTime(event.endsAt, true)}</small>}</div>
            <div className="legal-event-content"><div className="management-record-top"><strong>{event.title}</strong><span className={`management-status${event.status === 'cancelled' ? ' management-status--inactive' : ''}`}>{event.status === 'scheduled' ? 'AGENDADO' : event.status === 'completed' ? 'CONCLUÍDO' : 'CANCELADO'}</span></div>
              {event.description && <p>{event.description}</p>}
              <div className="legal-event-meta">{event.caseReference && <span>{event.caseReference}</span>}{event.clientName && <span>{event.clientName}</span>}{event.assignedUserName && <span>{event.assignedUserName}</span>}{event.location && <span>{event.location}</span>}</div>
              {canManage && event.status === 'scheduled' && <form action={updateCalendarEventStatus} className="legal-event-actions"><input type="hidden" name="eventId" value={event.id} /><button className="management-text-link" type="submit" name="status" value="completed">Marcar concluído</button><button className="management-danger-link" type="submit" name="status" value="cancelled">Cancelar evento</button></form>}
            </div>
          </article>)}
        </div>
      </section>
    </div>
  </>
}
