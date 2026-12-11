import Link from 'next/link'
import {
  Building2,
  BriefcaseBusiness,
  Check,
  CircleAlert,
  LockKeyhole,
  ShieldCheck,
  UsersRound,
} from 'lucide-react'
import {
  createDepartment,
  createPosition,
  addExistingMember,
  createRole,
  deleteRole,
  updateDepartment,
  updateMemberProfile,
  updatePosition,
  updateRole,
  updateRolePermissions,
} from '@/app/workspace/management-actions'
import { permissionCatalog } from '@/lib/permissions'

type Department = { id: string; name: string; code: string; description: string; status: string; parentId: string | null }
type Position = { id: string; title: string; code: string; description: string; status: string; departmentId: string | null }
type Role = { id: string; code: string; name: string; description: string; isSystem: boolean; memberCount?: number }
type Member = {
  userId: string
  name: string
  email: string
  role: string
  status: string
  positionId: string | null
  supervisorUserId: string | null
  departmentIds: string[]
  primaryDepartmentId: string | null
}

type DepartmentPanelProps = {
  departments: Department[]
  positions: Position[]
  result?: string
  canManageDepartments: boolean
  canReadPositions: boolean
  canManagePositions: boolean
}

const resultCopy: Record<string, string> = {
  'department-created': 'Departamento criado e associado ao escritório.',
  'department-updated': 'Departamento atualizado.',
  'position-created': 'Cargo criado e disponível para a equipa.',
  'position-updated': 'Cargo atualizado.',
  'role-created': 'Papel criado. Atribua-lhe permissões antes de o utilizar.',
  'role-updated': 'Papel atualizado.',
  'role-deleted': 'Papel removido.',
  saved: 'Permissões atualizadas.',
  'member-updated': 'Perfil da equipa atualizado.',
  'member-added': 'A conta foi associada ao escritório com o papel selecionado.',
  'member-unavailable': 'Não foi possível associar a conta. Confirme que o e-mail já está registado e que a pessoa ainda não pertence a este escritório.',
  'last-admin': 'O último administrador ativo não pode perder o acesso administrativo.',
  'cannot-disable-self': 'Não pode desativar a sua própria conta neste espaço.',
  'role-in-use': 'Este papel continua atribuído. Reatribua os membros antes de o remover.',
  'role-protected': 'Os papéis de sistema protegidos não podem ser removidos.',
  duplicate: 'Já existe um registo com esse nome ou identificador neste escritório.',
  invalid: 'Verifique os campos e tente novamente.',
  error: 'Não foi possível concluir a operação. Nenhuma alteração parcial foi guardada.',
}

export function ManagementHeading({
  eyebrow,
  title,
  description,
  icon,
}: {
  eyebrow: string
  title: string
  description: string
  icon: 'building' | 'users' | 'roles' | 'permissions'
}) {
  const Icon = icon === 'building' ? Building2 : icon === 'users' ? UsersRound : icon === 'roles' ? BriefcaseBusiness : ShieldCheck
  return (
    <header className="workspace-heading management-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <span className="management-heading-icon" aria-hidden="true"><Icon size={19} /></span>
    </header>
  )
}

export function ManagementResult({ result }: { result?: string }) {
  if (!result) return null
  const message = resultCopy[result]
  if (!message) return null
  const isError = ['duplicate', 'invalid', 'error', 'last-admin', 'cannot-disable-self', 'role-in-use', 'role-protected', 'member-unavailable'].includes(result)
  const Icon = isError ? CircleAlert : Check
  return <p className={`management-result${isError ? ' management-result--error' : ''}`} role="status"><Icon size={15} />{message}</p>
}

export function DepartmentPanel({
  departments,
  positions,
  result,
  canManageDepartments,
  canReadPositions,
  canManagePositions,
}: DepartmentPanelProps) {
  return (
    <>
      <ManagementResult result={result} />
      <div className="management-grid management-grid--two">
        <section className="management-card" aria-labelledby="departments-heading">
          <div className="management-card-heading">
            <div><span className="management-card-kicker">ESTRUTURA</span><h2 id="departments-heading">Departamentos</h2></div>
            <span className="management-count">{departments.length.toString().padStart(2, '0')}</span>
          </div>
          <p className="management-intro">Organize as áreas do escritório. Um membro pode pertencer a vários departamentos.</p>
          {canManageDepartments && (
            <form action={createDepartment} className="management-form">
              <label className="management-label">Nome do departamento<input className="management-input" name="name" required minLength={2} maxLength={100} placeholder="Ex.: Contencioso" /></label>
              <label className="management-label">Descrição <span className="optional-label">OPCIONAL</span><textarea className="management-input management-textarea" name="description" maxLength={500} rows={2} placeholder="Responsabilidades principais" /></label>
              <label className="management-label">Departamento superior <span className="optional-label">OPCIONAL</span><select className="management-input" name="parentId" defaultValue=""><option value="">Sem departamento superior</option>{departments.filter((department) => department.status === 'active').map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
              <button className="button-primary management-submit" type="submit">Criar departamento</button>
            </form>
          )}
          <div className="management-record-list">
            {departments.length === 0 ? <p className="management-empty">Ainda não existem departamentos. Crie o primeiro para organizar a equipa.</p> : departments.map((department) => (
              <article className="management-record" key={department.id}>
                {canManageDepartments ? (
                  <form action={updateDepartment} className="management-record-form">
                    <input type="hidden" name="id" value={department.id} />
                    <div className="management-record-top"><span className="management-code">{department.code}</span><span className={`management-status${department.status === 'inactive' ? ' management-status--inactive' : ''}`}>{department.status === 'active' ? 'ATIVO' : 'INATIVO'}</span></div>
                    <label className="management-label">Nome<input className="management-input" name="name" required minLength={2} maxLength={100} defaultValue={department.name} /></label>
                    <label className="management-label">Descrição<textarea className="management-input management-textarea" name="description" maxLength={500} rows={2} defaultValue={department.description} /></label>
                    <div className="management-form-footer"><label className="management-label management-label--compact">Estado<select className="management-input" name="status" defaultValue={department.status}><option value="active">Ativo</option><option value="inactive">Inativo</option></select></label><button className="button-secondary" type="submit">Guardar</button></div>
                  </form>
                ) : (
                  <div className="management-record-read"><div className="management-record-top"><strong>{department.name}</strong><span className={`management-status${department.status === 'inactive' ? ' management-status--inactive' : ''}`}>{department.status === 'active' ? 'ATIVO' : 'INATIVO'}</span></div><p>{department.description || 'Sem descrição.'}</p></div>
                )}
              </article>
            ))}
          </div>
        </section>

        {canReadPositions && <section className="management-card" aria-labelledby="positions-heading">
          <div className="management-card-heading">
            <div><span className="management-card-kicker">FUNÇÕES</span><h2 id="positions-heading">Cargos profissionais</h2></div>
            <span className="management-count">{positions.length.toString().padStart(2, '0')}</span>
          </div>
          <p className="management-intro">Defina títulos profissionais reutilizáveis, ligados a um departamento quando fizer sentido.</p>
          {canManagePositions && (
            <form action={createPosition} className="management-form">
              <label className="management-label">Título do cargo<input className="management-input" name="title" required minLength={2} maxLength={100} placeholder="Ex.: Advogado associado" /></label>
              <label className="management-label">Departamento <span className="optional-label">OPCIONAL</span><select className="management-input" name="departmentId" defaultValue=""><option value="">Transversal ao escritório</option>{departments.filter((department) => department.status === 'active').map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
              <label className="management-label">Descrição <span className="optional-label">OPCIONAL</span><textarea className="management-input management-textarea" name="description" maxLength={500} rows={2} placeholder="Responsabilidades do cargo" /></label>
              <button className="button-primary management-submit" type="submit">Criar cargo</button>
            </form>
          )}
          <div className="management-record-list">
            {positions.length === 0 ? <p className="management-empty">Ainda não existem cargos. Crie títulos profissionais para os perfis da equipa.</p> : positions.map((position) => (
              <article className="management-record" key={position.id}>
                {canManagePositions ? (
                  <form action={updatePosition} className="management-record-form">
                    <input type="hidden" name="id" value={position.id} />
                    <div className="management-record-top"><span className="management-code">{position.code}</span><span className={`management-status${position.status === 'inactive' ? ' management-status--inactive' : ''}`}>{position.status === 'active' ? 'ATIVO' : 'INATIVO'}</span></div>
                    <label className="management-label">Título<input className="management-input" name="title" required minLength={2} maxLength={100} defaultValue={position.title} /></label>
                    <label className="management-label">Departamento<select className="management-input" name="departmentId" defaultValue={position.departmentId ?? ''}><option value="">Transversal ao escritório</option>{departments.filter((department) => department.status === 'active').map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
                    <label className="management-label">Descrição<textarea className="management-input management-textarea" name="description" maxLength={500} rows={2} defaultValue={position.description} /></label>
                    <div className="management-form-footer"><label className="management-label management-label--compact">Estado<select className="management-input" name="status" defaultValue={position.status}><option value="active">Ativo</option><option value="inactive">Inativo</option></select></label><button className="button-secondary" type="submit">Guardar</button></div>
                  </form>
                ) : (
                  <div className="management-record-read"><div className="management-record-top"><strong>{position.title}</strong><span className={`management-status${position.status === 'inactive' ? ' management-status--inactive' : ''}`}>{position.status === 'active' ? 'ATIVO' : 'INATIVO'}</span></div><p>{position.description || 'Sem descrição.'}</p></div>
                )}
              </article>
            ))}
          </div>
        </section>}
      </div>
    </>
  )
}

export function RolesPanel({ roles, result, canManage }: { roles: Role[]; result?: string; canManage: boolean }) {
  return (
    <>
      <ManagementResult result={result} />
      <div className="management-grid management-grid--roles">
        <section className="management-card" aria-labelledby="roles-heading">
          <div className="management-card-heading"><div><span className="management-card-kicker">ACESSO</span><h2 id="roles-heading">Papéis do escritório</h2></div><span className="management-count">{roles.length.toString().padStart(2, '0')}</span></div>
          <p className="management-intro">Os papéis representam funções profissionais. As permissões podem ser ajustadas separadamente.</p>
          {canManage && <form action={createRole} className="management-form management-form--compact">
            <label className="management-label">Nome do novo papel<input className="management-input" name="name" required minLength={2} maxLength={80} placeholder="Ex.: Coordenador de equipa" /></label>
            <label className="management-label">Descrição <span className="optional-label">OPCIONAL</span><textarea className="management-input management-textarea" name="description" maxLength={500} rows={2} placeholder="Responsabilidades e âmbito do papel" /></label>
            <button className="button-primary management-submit" type="submit">Criar papel personalizado</button>
          </form>}
        </section>
        <section className="management-card management-card--wide" aria-label="Papéis existentes">
          <div className="management-role-list">
            {roles.map((role) => <article className="management-role-card" key={role.id}>
              <div className="management-role-symbol"><BriefcaseBusiness size={18} /></div>
              <div className="management-role-content">
                <div className="management-role-title"><div><h3>{role.name}</h3><span className="management-code">{role.code}</span></div><span className={`management-status${role.isSystem ? '' : ' management-status--custom'}`}>{role.isSystem ? 'PREDEFINIDO' : 'PERSONALIZADO'}</span></div>
                {canManage ? <form action={updateRole} className="management-role-edit"><input type="hidden" name="id" value={role.id} /><label className="management-label">Nome<input className="management-input" name="name" required minLength={2} maxLength={80} defaultValue={role.name} /></label><label className="management-label">Descrição<textarea className="management-input management-textarea" name="description" maxLength={500} rows={2} defaultValue={role.description} /></label><div className="management-form-footer"><span className="management-member-count">{role.memberCount ?? 0} membros</span><button className="button-secondary" type="submit">Guardar</button></div></form> : <p className="management-role-description">{role.description || 'Sem descrição.'}</p>}
                <div className="management-role-actions"><Link className="management-text-link" href={`/workspace/permissions?role=${role.id}`}>Configurar permissões <span aria-hidden="true">→</span></Link>{canManage && !role.isSystem && (role.memberCount ?? 0) === 0 && <form action={deleteRole}><input type="hidden" name="id" value={role.id} /><button className="management-danger-link" type="submit">Remover papel</button></form>}</div>
              </div>
            </article>)}
          </div>
          <p className="management-footnote"><LockKeyhole size={13} /> O papel de administrador permanece protegido para evitar bloquear o acesso do escritório.</p>
        </section>
      </div>
    </>
  )
}

export function PermissionsPanel({
  roles,
  selectedRole,
  granted,
  result,
  canManage,
}: {
  roles: Role[]
  selectedRole: Role | null
  granted: string[]
  result?: string
  canManage: boolean
}) {
  const isProtected = selectedRole?.code === 'firm_admin'
  const selected = new Set(granted)
  const groups = Array.from(new Set(permissionCatalog.map((permission) => permission.group)))
  return (
    <>
      <ManagementResult result={result} />
      <section className="management-card permission-card" aria-labelledby="permission-heading">
        <div className="management-card-heading"><div><span className="management-card-kicker">CONTROLO DE ACESSO</span><h2 id="permission-heading">Permissões por papel</h2></div><span className="management-count"><ShieldCheck size={18} /></span></div>
        <p className="management-intro">Defina o que cada papel pode consultar ou gerir. A autorização também é validada no servidor em cada operação.</p>
        <nav className="role-picker" aria-label="Selecionar papel">
          {roles.map((role) => <Link key={role.id} className={`role-picker-link${role.id === selectedRole?.id ? ' role-picker-link--active' : ''}`} href={`/workspace/permissions?role=${role.id}`} aria-current={role.id === selectedRole?.id ? 'page' : undefined}>{role.name}</Link>)}
        </nav>
        {!selectedRole ? <p className="management-empty">Não existem papéis para configurar.</p> : <>
          <div className="permission-role-summary"><span className="management-role-symbol"><BriefcaseBusiness size={17} /></span><div><strong>{selectedRole.name}</strong><small>{selectedRole.description || 'Papel sem descrição.'}</small></div><span className={`management-status${selectedRole.isSystem ? '' : ' management-status--custom'}`}>{selectedRole.isSystem ? 'PREDEFINIDO' : 'PERSONALIZADO'}</span></div>
          {isProtected && <p className="permission-notice"><LockKeyhole size={14} /> O papel administrador recebe o conjunto completo de permissões e não pode ser reduzido.</p>}
          {canManage && !isProtected ? <form action={updateRolePermissions}>
            <input type="hidden" name="roleId" value={selectedRole.id} />
            <div className="permission-groups">{groups.map((group) => <fieldset className="permission-group" key={group}><legend>{group}</legend>{permissionCatalog.filter((permission) => permission.group === group).map((permission) => <label className="permission-row" key={permission.key}><span><strong>{permission.label}</strong><small>{permission.key}</small></span><input type="checkbox" name="permission" value={permission.key} defaultChecked={selected.has(permission.key)} /></label>)}</fieldset>)}</div>
            <div className="permission-save-row"><span>As alterações aplicam-se imediatamente às sessões ativas.</span><button className="button-primary management-submit" type="submit">Guardar permissões</button></div>
          </form> : <div className="permission-groups">{groups.map((group) => <fieldset className="permission-group" key={group}><legend>{group}</legend>{permissionCatalog.filter((permission) => permission.group === group).map((permission) => <div className="permission-row" key={permission.key}><span><strong>{permission.label}</strong><small>{permission.key}</small></span><span className={`permission-state${selected.has(permission.key) ? ' permission-state--granted' : ''}`}>{selected.has(permission.key) ? 'Permitido' : 'Sem acesso'}</span></div>)}</fieldset>)}</div>}
        </>}
      </section>
      <p className="management-footnote"><LockKeyhole size={13} /> A ausência de uma permissão significa acesso negado. A segurança não depende apenas da navegação visível.</p>
    </>
  )
}

export function MembersPanel({
  members,
  roles,
  departments,
  positions,
  result,
  canManage,
  canManageRoles,
  canReadDepartments,
  canReadPositions,
}: {
  members: Member[]
  roles: Role[]
  departments: Department[]
  positions: Position[]
  result?: string
  canManage: boolean
  canManageRoles: boolean
  canReadDepartments: boolean
  canReadPositions: boolean
}) {
  return (
    <>
      <ManagementResult result={result} />
      <section className="management-card" aria-labelledby="members-heading">
        <div className="management-card-heading"><div><span className="management-card-kicker">PESSOAS</span><h2 id="members-heading">Membros do escritório</h2></div><span className="management-count">{members.length.toString().padStart(2, '0')}</span></div>
        <p className="management-intro">Associe cada pessoa a um papel, cargo, supervisor e a um ou mais departamentos. As alterações são aplicadas no servidor.</p>
        <p className="permission-notice"><UsersRound size={14} /> Associe contas já registadas na NSIKU. O envio de convites por e-mail requer a integração de correio, ainda não configurada.</p>
        {canManage && canManageRoles && <form action={addExistingMember} className="management-form member-add-form">
          <div><span className="management-card-kicker">NOVO ACESSO</span><strong className="member-add-title">Adicionar membro registado</strong><p className="management-intro">A pessoa precisa de criar a própria conta antes de ser associada ao escritório.</p></div>
          <div className="member-field-grid"><label className="management-label">E-mail da conta<input className="management-input" type="email" name="email" required maxLength={254} autoComplete="email" placeholder="nome@escritorio.ao" /></label><label className="management-label">Papel inicial<select className="management-input" name="roleCode" required defaultValue=""><option value="" disabled>Selecionar papel</option>{roles.map((role) => <option key={role.id} value={role.code}>{role.name}</option>)}</select></label></div>
          <button className="button-primary management-submit" type="submit">Associar membro</button>
        </form>}
        <div className="member-list">{members.length === 0 ? <p className="management-empty">Ainda não existem membros neste escritório.</p> : members.map((member) => (
          <article className="member-card" key={member.userId}>
            <header className="member-card-heading"><span className="user-avatar member-avatar">{member.name.slice(0, 1).toUpperCase()}</span><div className="member-identity"><strong>{member.name}</strong><span>{member.email}</span></div><span className={`management-status${member.status === 'inactive' ? ' management-status--inactive' : ''}`}>{member.status === 'active' ? 'ATIVO' : 'INATIVO'}</span></header>
            {canManage ? <form action={updateMemberProfile} className="member-edit-form">
              <input type="hidden" name="userId" value={member.userId} />
              {!canManageRoles && <input type="hidden" name="roleCode" value={member.role} />}
              {!canReadPositions && <input type="hidden" name="positionId" value={member.positionId ?? ''} />}
              <div className="member-field-grid">
                {canManageRoles && <label className="management-label">Papel de acesso<select className="management-input" name="roleCode" defaultValue={member.role} required>{roles.map((role) => <option key={role.id} value={role.code}>{role.name}</option>)}</select></label>}
                {canReadPositions && <label className="management-label">Cargo profissional<select className="management-input" name="positionId" defaultValue={member.positionId ?? ''}><option value="">Sem cargo atribuído</option>{positions.filter((position) => position.status === 'active').map((position) => <option key={position.id} value={position.id}>{position.title}</option>)}</select></label>}
                <label className="management-label">Supervisor<select className="management-input" name="supervisorUserId" defaultValue={member.supervisorUserId ?? ''}><option value="">Sem supervisor</option>{members.filter((candidate) => candidate.userId !== member.userId && candidate.status === 'active').map((candidate) => <option key={candidate.userId} value={candidate.userId}>{candidate.name}</option>)}</select></label>
                <label className="management-label">Estado<select className="management-input" name="status" defaultValue={member.status}><option value="active">Ativo</option><option value="inactive">Inativo</option></select></label>
              </div>
              {canReadDepartments && <><input type="hidden" name="departmentAssignmentsEditable" value="1" /><fieldset className="member-department-fieldset"><legend>Departamentos</legend>{departments.filter((department) => department.status === 'active').length === 0 ? <p className="management-empty">Crie um departamento antes de associar a equipa.</p> : <div className="department-checkboxes">{departments.filter((department) => department.status === 'active').map((department) => <label key={department.id} className="department-checkbox"><input type="checkbox" name="departmentId" value={department.id} defaultChecked={member.departmentIds.includes(department.id)} /><span>{department.name}</span></label>)}</div>}</fieldset>
              <div className="member-form-footer"><label className="management-label management-label--compact">Departamento principal<select className="management-input" name="primaryDepartmentId" defaultValue={member.primaryDepartmentId ?? ''}><option value="">Nenhum</option>{departments.filter((department) => department.status === 'active').map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label><button className="button-primary management-submit" type="submit">Guardar perfil</button></div></>}
              {!canReadDepartments && <div className="member-form-footer"><p className="member-security-note">A associação a departamentos não está disponível para o seu papel.</p><button className="button-primary management-submit" type="submit">Guardar perfil</button></div>}
              <p className="member-security-note">O último administrador ativo mantém sempre o acesso ao escritório.</p>
            </form> : <div className="member-read-summary"><span>{roles.find((role) => role.code === member.role)?.name ?? member.role}</span><span>{departments.filter((department) => member.departmentIds.includes(department.id)).map((department) => department.name).join(' · ') || 'Sem departamento atribuído'}</span></div>}
          </article>
        ))}</div>
      </section>
    </>
  )
}
