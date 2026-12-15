-- 0013: Tabelas de domínio em falta (clientes, processos, eventos, versões de documento, portal)
-- Estas tabelas são referenciadas por foreign keys na migração 0006 (financial_records)
-- mas não eram criadas por nenhuma migração anterior.

-- ─── law_firm_clients ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.law_firm_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  client_type text NOT NULL DEFAULT 'individual' CHECK (client_type IN ('individual', 'company')),
  full_name text NOT NULL,
  nif text,
  email text,
  phone text,
  address text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
  notes text NOT NULL DEFAULT '',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT law_firm_clients_id_tenant_unique UNIQUE (id, tenant_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS law_firm_clients_id_tenant_unique_idx
  ON public.law_firm_clients (id, tenant_id);
CREATE INDEX IF NOT EXISTS law_firm_clients_tenant_status_idx
  ON public.law_firm_clients (tenant_id, status);
CREATE INDEX IF NOT EXISTS law_firm_clients_tenant_email_idx
  ON public.law_firm_clients (tenant_id, lower(email));

ALTER TABLE public.law_firm_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_clients FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_clients' AND policyname = 'tenant_isolation_law_firm_clients_all'
  ) THEN
    CREATE POLICY tenant_isolation_law_firm_clients_all ON public.law_firm_clients
      FOR ALL USING (tenant_id = current_tenant_id())
      WITH CHECK (tenant_id = current_tenant_id());
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.law_firm_clients TO app_role;

-- ─── law_firm_cases ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.law_firm_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  case_reference text NOT NULL,
  title text NOT NULL,
  client_id uuid NOT NULL,
  court_case_number text,
  opposing_party text,
  court_name text,
  jurisdiction text NOT NULL DEFAULT 'Angola',
  area_of_law text NOT NULL,
  case_type text NOT NULL DEFAULT 'other',
  assigned_lawyer_id text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'awaiting_response', 'closed', 'archived')),
  description text NOT NULL DEFAULT '',
  opened_at date NOT NULL,
  closed_at date,
  next_hearing_at timestamptz,
  next_deadline_at timestamptz,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT law_firm_cases_id_tenant_unique UNIQUE (id, tenant_id),
  CONSTRAINT law_firm_cases_client_tenant_fk FOREIGN KEY (client_id, tenant_id) REFERENCES public.law_firm_clients(id, tenant_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS law_firm_cases_id_tenant_unique_idx
  ON public.law_firm_cases (id, tenant_id);
CREATE INDEX IF NOT EXISTS law_firm_cases_tenant_status_idx
  ON public.law_firm_cases (tenant_id, status);
CREATE INDEX IF NOT EXISTS law_firm_cases_tenant_client_idx
  ON public.law_firm_cases (tenant_id, client_id);

ALTER TABLE public.law_firm_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_cases FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_cases' AND policyname = 'tenant_isolation_law_firm_cases_all'
  ) THEN
    CREATE POLICY tenant_isolation_law_firm_cases_all ON public.law_firm_cases
      FOR ALL USING (tenant_id = current_tenant_id())
      WITH CHECK (tenant_id = current_tenant_id());
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.law_firm_cases TO app_role;

-- ─── law_firm_case_members ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.law_firm_case_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  case_id uuid NOT NULL,
  user_id text NOT NULL,
  member_role text NOT NULL DEFAULT 'collaborator',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT law_firm_case_members_case_tenant_fk FOREIGN KEY (case_id, tenant_id) REFERENCES public.law_firm_cases(id, tenant_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS law_firm_case_members_tenant_case_idx
  ON public.law_firm_case_members (tenant_id, case_id);
CREATE INDEX IF NOT EXISTS law_firm_case_members_tenant_user_idx
  ON public.law_firm_case_members (tenant_id, user_id);

ALTER TABLE public.law_firm_case_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_case_members FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_case_members' AND policyname = 'tenant_isolation_law_firm_case_members_all'
  ) THEN
    CREATE POLICY tenant_isolation_law_firm_case_members_all ON public.law_firm_case_members
      FOR ALL USING (
        tenant_id = current_tenant_id()
        AND case_id IN (SELECT id FROM public.law_firm_cases WHERE tenant_id = current_tenant_id())
      )
      WITH CHECK (
        tenant_id = current_tenant_id()
        AND case_id IN (SELECT id FROM public.law_firm_cases WHERE tenant_id = current_tenant_id())
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.law_firm_case_members TO app_role;

-- ─── law_firm_case_events ───────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.law_firm_case_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  case_id uuid NOT NULL,
  event_type text NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  event_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT law_firm_case_events_case_tenant_fk FOREIGN KEY (case_id, tenant_id) REFERENCES public.law_firm_cases(id, tenant_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS law_firm_case_events_tenant_case_idx
  ON public.law_firm_case_events (tenant_id, case_id);
CREATE INDEX IF NOT EXISTS law_firm_case_events_tenant_created_idx
  ON public.law_firm_case_events (tenant_id, created_at DESC);

ALTER TABLE public.law_firm_case_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_case_events FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_case_events' AND policyname = 'tenant_isolation_law_firm_case_events_all'
  ) THEN
    CREATE POLICY tenant_isolation_law_firm_case_events_all ON public.law_firm_case_events
      FOR ALL USING (
        tenant_id = current_tenant_id()
        AND case_id IN (SELECT id FROM public.law_firm_cases WHERE tenant_id = current_tenant_id())
      )
      WITH CHECK (
        tenant_id = current_tenant_id()
        AND case_id IN (SELECT id FROM public.law_firm_cases WHERE tenant_id = current_tenant_id())
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.law_firm_case_events TO app_role;

-- ─── law_firm_calendar_events ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.law_firm_calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  all_day boolean NOT NULL DEFAULT false,
  case_id uuid,
  client_id uuid,
  assigned_user_id text,
  location text,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT law_firm_calendar_events_case_tenant_fk FOREIGN KEY (case_id, tenant_id) REFERENCES public.law_firm_cases(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT law_firm_calendar_events_client_tenant_fk FOREIGN KEY (client_id, tenant_id) REFERENCES public.law_firm_clients(id, tenant_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS law_firm_calendar_events_tenant_starts_idx
  ON public.law_firm_calendar_events (tenant_id, starts_at);
CREATE INDEX IF NOT EXISTS law_firm_calendar_events_tenant_case_idx
  ON public.law_firm_calendar_events (tenant_id, case_id);

ALTER TABLE public.law_firm_calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_calendar_events FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_calendar_events' AND policyname = 'tenant_isolation_law_firm_calendar_events_all'
  ) THEN
    CREATE POLICY tenant_isolation_law_firm_calendar_events_all ON public.law_firm_calendar_events
      FOR ALL USING (tenant_id = current_tenant_id())
      WITH CHECK (tenant_id = current_tenant_id());
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.law_firm_calendar_events TO app_role;

-- ─── law_firm_document_versions ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.law_firm_document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  document_id uuid NOT NULL,
  version_number integer NOT NULL,
  content jsonb NOT NULL DEFAULT '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  title text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT law_firm_document_versions_document_tenant_fk FOREIGN KEY (document_id, tenant_id) REFERENCES public.law_firm_documents(id, tenant_id) ON DELETE RESTRICT,
  UNIQUE (tenant_id, document_id, version_number)
);

CREATE INDEX IF NOT EXISTS law_firm_document_versions_lookup_idx
  ON public.law_firm_document_versions (tenant_id, document_id, version_number DESC);

ALTER TABLE public.law_firm_document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_document_versions FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_document_versions' AND policyname = 'tenant_isolation_law_firm_document_versions_all'
  ) THEN
    CREATE POLICY tenant_isolation_law_firm_document_versions_all ON public.law_firm_document_versions
      FOR ALL USING (
        tenant_id = current_tenant_id()
        AND document_id IN (SELECT id FROM public.law_firm_documents WHERE tenant_id = current_tenant_id())
      )
      WITH CHECK (
        tenant_id = current_tenant_id()
        AND document_id IN (SELECT id FROM public.law_firm_documents WHERE tenant_id = current_tenant_id())
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.law_firm_document_versions TO app_role;

-- ─── law_firm_client_portal_access ──────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.law_firm_client_portal_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  user_id text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT law_firm_client_portal_access_client_tenant_fk FOREIGN KEY (client_id, tenant_id) REFERENCES public.law_firm_clients(id, tenant_id) ON DELETE RESTRICT,
  UNIQUE (tenant_id, client_id, user_id)
);

CREATE INDEX IF NOT EXISTS law_firm_client_portal_access_tenant_client_idx
  ON public.law_firm_client_portal_access (tenant_id, client_id);
CREATE INDEX IF NOT EXISTS law_firm_client_portal_access_tenant_user_idx
  ON public.law_firm_client_portal_access (tenant_id, user_id);

ALTER TABLE public.law_firm_client_portal_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_client_portal_access FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_client_portal_access' AND policyname = 'tenant_isolation_law_firm_client_portal_access_all'
  ) THEN
    CREATE POLICY tenant_isolation_law_firm_client_portal_access_all ON public.law_firm_client_portal_access
      FOR ALL USING (tenant_id = current_tenant_id())
      WITH CHECK (tenant_id = current_tenant_id());
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.law_firm_client_portal_access TO app_role;

-- ─── law_firm_client_messages ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.law_firm_client_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  sender_user_id text NOT NULL,
  sender_type text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CONSTRAINT law_firm_client_messages_client_tenant_fk FOREIGN KEY (client_id, tenant_id) REFERENCES public.law_firm_clients(id, tenant_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS law_firm_client_messages_tenant_client_idx
  ON public.law_firm_client_messages (tenant_id, client_id);
CREATE INDEX IF NOT EXISTS law_firm_client_messages_tenant_created_idx
  ON public.law_firm_client_messages (tenant_id, created_at DESC);

ALTER TABLE public.law_firm_client_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_client_messages FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_client_messages' AND policyname = 'tenant_isolation_law_firm_client_messages_all'
  ) THEN
    CREATE POLICY tenant_isolation_law_firm_client_messages_all ON public.law_firm_client_messages
      FOR ALL USING (tenant_id = current_tenant_id())
      WITH CHECK (tenant_id = current_tenant_id());
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.law_firm_client_messages TO app_role;
