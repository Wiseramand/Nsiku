CREATE TABLE IF NOT EXISTS public.law_firm_departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NOT NULL,
  description text NOT NULL DEFAULT '',
  parent_id uuid,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code),
  UNIQUE (id, tenant_id),
  FOREIGN KEY (parent_id, tenant_id) REFERENCES public.law_firm_departments(id, tenant_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.law_firm_job_positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  title text NOT NULL,
  code text NOT NULL,
  description text NOT NULL DEFAULT '',
  department_id uuid,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code),
  UNIQUE (id, tenant_id),
  FOREIGN KEY (department_id, tenant_id) REFERENCES public.law_firm_departments(id, tenant_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.law_firm_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code),
  UNIQUE (id, tenant_id)
);

CREATE TABLE IF NOT EXISTS public.law_firm_role_permissions (
  tenant_id uuid NOT NULL,
  role_id uuid NOT NULL,
  permission_key text NOT NULL,
  granted boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, permission_key),
  FOREIGN KEY (role_id, tenant_id) REFERENCES public.law_firm_roles(id, tenant_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.law_firm_member_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  user_id text NOT NULL,
  position_id uuid,
  supervisor_user_id text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES public.law_firm_memberships(tenant_id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (position_id, tenant_id) REFERENCES public.law_firm_job_positions(id, tenant_id) ON DELETE SET NULL,
  FOREIGN KEY (tenant_id, supervisor_user_id) REFERENCES public.law_firm_memberships(tenant_id, user_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.law_firm_member_departments (
  tenant_id uuid NOT NULL,
  user_id text NOT NULL,
  department_id uuid NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id, department_id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES public.law_firm_memberships(tenant_id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (department_id, tenant_id) REFERENCES public.law_firm_departments(id, tenant_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.law_firm_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  actor_user_id text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS law_firm_departments_tenant_status_idx ON public.law_firm_departments (tenant_id, status);
CREATE INDEX IF NOT EXISTS law_firm_job_positions_tenant_status_idx ON public.law_firm_job_positions (tenant_id, status);
CREATE INDEX IF NOT EXISTS law_firm_roles_tenant_idx ON public.law_firm_roles (tenant_id);
CREATE INDEX IF NOT EXISTS law_firm_role_permissions_tenant_idx ON public.law_firm_role_permissions (tenant_id);
CREATE INDEX IF NOT EXISTS law_firm_member_profiles_tenant_status_idx ON public.law_firm_member_profiles (tenant_id, status);
CREATE INDEX IF NOT EXISTS law_firm_member_departments_user_idx ON public.law_firm_member_departments (tenant_id, user_id);
CREATE UNIQUE INDEX IF NOT EXISTS law_firm_member_departments_primary_idx ON public.law_firm_member_departments (tenant_id, user_id) WHERE is_primary;
CREATE INDEX IF NOT EXISTS law_firm_audit_logs_tenant_created_idx ON public.law_firm_audit_logs (tenant_id, created_at DESC);

ALTER TABLE public.law_firm_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_departments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_job_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_job_positions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_roles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_role_permissions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_member_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_member_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_member_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_member_departments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_audit_logs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS departments_tenant_scope ON public.law_firm_departments;
CREATE POLICY departments_tenant_scope ON public.law_firm_departments FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS positions_tenant_scope ON public.law_firm_job_positions;
CREATE POLICY positions_tenant_scope ON public.law_firm_job_positions FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS roles_tenant_scope ON public.law_firm_roles;
CREATE POLICY roles_tenant_scope ON public.law_firm_roles FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS role_permissions_tenant_scope ON public.law_firm_role_permissions;
CREATE POLICY role_permissions_tenant_scope ON public.law_firm_role_permissions FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS member_profiles_tenant_scope ON public.law_firm_member_profiles;
CREATE POLICY member_profiles_tenant_scope ON public.law_firm_member_profiles FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS member_departments_tenant_scope ON public.law_firm_member_departments;
CREATE POLICY member_departments_tenant_scope ON public.law_firm_member_departments FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS audit_logs_select_tenant ON public.law_firm_audit_logs;
CREATE POLICY audit_logs_select_tenant ON public.law_firm_audit_logs FOR SELECT
  USING (tenant_id::text = current_setting('app.tenant_id', true));
DROP POLICY IF EXISTS audit_logs_insert_tenant ON public.law_firm_audit_logs;
CREATE POLICY audit_logs_insert_tenant ON public.law_firm_audit_logs FOR INSERT
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));

INSERT INTO public.law_firm_roles (tenant_id, code, name, description, is_system)
SELECT f.id, r.code, r.name, r.description, true
FROM public.law_firms f
CROSS JOIN (VALUES
  ('firm_admin', 'Administrador do escritório', 'Acesso administrativo total ao espaço da firma.'),
  ('managing_partner', 'Sócio-gerente', 'Coordenação e supervisão do escritório.'),
  ('administrative', 'Administrativo', 'Gestão operacional e de registos administrativos.'),
  ('secretariat', 'Secretariado', 'Apoio administrativo, agenda e comunicações.'),
  ('associate_lawyer', 'Advogado associado', 'Atuação jurídica em processos autorizados.'),
  ('trainee_lawyer', 'Advogado estagiário', 'Atuação supervisionada e preparação de minutas.'),
  ('finance', 'Financeiro', 'Acesso a operações financeiras autorizadas.'),
  ('client', 'Cliente', 'Acesso futuro ao portal do cliente.')
) AS r(code, name, description)
ON CONFLICT (tenant_id, code) DO NOTHING;

WITH catalog(role_code, permission_key) AS (VALUES
  ('firm_admin', 'dashboard.read'), ('firm_admin', 'organization.read'), ('firm_admin', 'organization.manage'),
  ('firm_admin', 'departments.read'), ('firm_admin', 'departments.manage'), ('firm_admin', 'positions.read'), ('firm_admin', 'positions.manage'),
  ('firm_admin', 'members.read'), ('firm_admin', 'members.manage'), ('firm_admin', 'roles.read'), ('firm_admin', 'roles.manage'),
  ('firm_admin', 'permissions.read'), ('firm_admin', 'permissions.manage'), ('firm_admin', 'audit.read'),
  ('managing_partner', 'dashboard.read'), ('managing_partner', 'organization.read'), ('managing_partner', 'departments.read'),
  ('managing_partner', 'positions.read'), ('managing_partner', 'members.read'), ('managing_partner', 'roles.read'), ('managing_partner', 'permissions.read'),
  ('administrative', 'dashboard.read'), ('administrative', 'organization.read'), ('administrative', 'departments.read'),
  ('administrative', 'positions.read'), ('administrative', 'members.read'),
  ('secretariat', 'dashboard.read'), ('secretariat', 'organization.read'), ('secretariat', 'departments.read'), ('secretariat', 'positions.read'),
  ('associate_lawyer', 'dashboard.read'), ('associate_lawyer', 'organization.read'), ('associate_lawyer', 'departments.read'), ('associate_lawyer', 'positions.read'),
  ('trainee_lawyer', 'dashboard.read'), ('trainee_lawyer', 'organization.read'), ('trainee_lawyer', 'departments.read'), ('trainee_lawyer', 'positions.read'),
  ('finance', 'dashboard.read'), ('finance', 'organization.read'), ('finance', 'departments.read'), ('client', 'dashboard.read')
)
INSERT INTO public.law_firm_role_permissions (tenant_id, role_id, permission_key, granted)
SELECT role.tenant_id, role.id, catalog.permission_key, true
FROM public.law_firm_roles role
JOIN catalog ON catalog.role_code = role.code
ON CONFLICT (role_id, permission_key) DO NOTHING;

INSERT INTO public.law_firm_member_profiles (tenant_id, user_id)
SELECT tenant_id, user_id FROM public.law_firm_memberships
ON CONFLICT (tenant_id, user_id) DO NOTHING;
