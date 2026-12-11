export const permissionCatalog = [
  { key: 'dashboard.read', label: 'Consultar visão geral', group: 'Espaço' },
  { key: 'organization.read', label: 'Consultar dados do escritório', group: 'Escritório' },
  { key: 'organization.manage', label: 'Alterar dados do escritório', group: 'Escritório' },
  { key: 'departments.read', label: 'Consultar departamentos', group: 'Estrutura' },
  { key: 'departments.manage', label: 'Criar e editar departamentos', group: 'Estrutura' },
  { key: 'positions.read', label: 'Consultar cargos', group: 'Estrutura' },
  { key: 'positions.manage', label: 'Criar e editar cargos', group: 'Estrutura' },
  { key: 'members.read', label: 'Consultar equipa', group: 'Equipa' },
  { key: 'members.manage', label: 'Gerir perfis da equipa', group: 'Equipa' },
  { key: 'chat.read', label: 'Usar conversas internas', group: 'Comunicação' },
  { key: 'roles.read', label: 'Consultar papéis', group: 'Acessos' },
  { key: 'roles.manage', label: 'Criar e editar papéis', group: 'Acessos' },
  { key: 'permissions.read', label: 'Consultar permissões', group: 'Acessos' },
  { key: 'permissions.manage', label: 'Atribuir permissões', group: 'Acessos' },
  { key: 'tasks.read', label: 'Consultar tarefas', group: 'Tarefas' },
  { key: 'tasks.manage', label: 'Criar e distribuir tarefas', group: 'Tarefas' },
  { key: 'tasks.update', label: 'Atualizar tarefas atribuídas', group: 'Tarefas' },
  { key: 'approvals.read', label: 'Consultar aprovações', group: 'Aprovações' },
  { key: 'approvals.manage', label: 'Rever e decidir aprovações', group: 'Aprovações' },
  { key: 'clients.read', label: 'Consultar clientes', group: 'Clientes e processos' },
  { key: 'clients.manage', label: 'Criar e editar clientes', group: 'Clientes e processos' },
  { key: 'cases.read', label: 'Consultar processos autorizados', group: 'Clientes e processos' },
  { key: 'cases.create', label: 'Abrir processos', group: 'Clientes e processos' },
  { key: 'cases.update', label: 'Atualizar processos atribuídos', group: 'Clientes e processos' },
  { key: 'cases.manage', label: 'Gerir todos os processos do escritório', group: 'Clientes e processos' },
  { key: 'calendar.read', label: 'Consultar agenda jurídica', group: 'Agenda' },
  { key: 'calendar.manage', label: 'Gerir eventos da agenda', group: 'Agenda' },
  { key: 'documents.read', label: 'Consultar documentos autorizados', group: 'Documentos' },
  { key: 'documents.create', label: 'Criar documentos e minutas', group: 'Documentos' },
  { key: 'documents.update', label: 'Editar documentos próprios', group: 'Documentos' },
  { key: 'documents.manage', label: 'Gerir documentos do escritório', group: 'Documentos' },
  { key: 'finance.read', label: 'Consultar registos financeiros', group: 'Financeiro' },
  { key: 'finance.manage', label: 'Gerir faturação, pagamentos e despesas', group: 'Financeiro' },
  { key: 'audit.read', label: 'Consultar registos de auditoria', group: 'Segurança' },
] as const

export type PermissionKey = (typeof permissionCatalog)[number]['key']

export const defaultRoles = [
  {
    code: 'firm_admin',
    name: 'Administrador do escritório',
    description: 'Acesso administrativo total ao espaço da firma.',
    permissionKeys: permissionCatalog.map(({ key }) => key),
  },
  {
    code: 'managing_partner',
    name: 'Sócio-gerente',
    description: 'Coordenação e supervisão do escritório.',
    permissionKeys: ['dashboard.read', 'organization.read', 'departments.read', 'positions.read', 'members.read', 'chat.read', 'roles.read', 'permissions.read', 'tasks.read', 'tasks.manage', 'tasks.update', 'approvals.read', 'approvals.manage', 'clients.read', 'clients.manage', 'cases.read', 'cases.create', 'cases.update', 'cases.manage', 'calendar.read', 'calendar.manage', 'documents.read', 'documents.create', 'documents.update', 'documents.manage', 'finance.read', 'finance.manage'],
  },
  {
    code: 'administrative',
    name: 'Administrativo',
    description: 'Gestão operacional e de registos administrativos.',
    permissionKeys: ['dashboard.read', 'organization.read', 'departments.read', 'positions.read', 'members.read', 'chat.read', 'tasks.read', 'tasks.update', 'clients.read', 'clients.manage', 'cases.read', 'cases.create', 'documents.read', 'documents.create', 'documents.update'],
  },
  {
    code: 'secretariat',
    name: 'Secretariado',
    description: 'Apoio administrativo, agenda e comunicações.',
    permissionKeys: ['dashboard.read', 'organization.read', 'departments.read', 'positions.read', 'chat.read', 'tasks.read', 'tasks.update', 'clients.read', 'cases.read', 'calendar.read', 'calendar.manage', 'documents.read'],
  },
  {
    code: 'associate_lawyer',
    name: 'Advogado associado',
    description: 'Atuação jurídica em processos autorizados.',
    permissionKeys: ['dashboard.read', 'organization.read', 'departments.read', 'positions.read', 'chat.read', 'tasks.read', 'tasks.update', 'approvals.read', 'approvals.manage', 'clients.read', 'cases.read', 'cases.create', 'cases.update', 'calendar.read', 'calendar.manage', 'documents.read', 'documents.create', 'documents.update'],
  },
  {
    code: 'trainee_lawyer',
    name: 'Advogado estagiário',
    description: 'Atuação supervisionada e preparação de minutas.',
    permissionKeys: ['dashboard.read', 'organization.read', 'departments.read', 'positions.read', 'chat.read', 'tasks.read', 'tasks.update', 'approvals.read', 'clients.read', 'cases.read', 'calendar.read', 'documents.read', 'documents.create', 'documents.update']
  },
  {
    code: 'finance',
    name: 'Financeiro',
    description: 'Acesso a operações financeiras autorizadas.',
    permissionKeys: ['dashboard.read', 'organization.read', 'departments.read', 'chat.read', 'finance.read', 'finance.manage'],
  },
  {
    code: 'client',
    name: 'Cliente',
    description: 'Acesso futuro ao portal do cliente.',
    permissionKeys: ['dashboard.read'],
  },
] as const

export const permissionKeys = permissionCatalog.map(({ key }) => key) as PermissionKey[]
