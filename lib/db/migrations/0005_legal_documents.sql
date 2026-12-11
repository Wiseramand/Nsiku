CREATE TABLE public.law_firm_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  title text NOT NULL,
  content jsonb NOT NULL DEFAULT '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  owner_user_id text NOT NULL,
  client_id uuid,
  case_id uuid,
  folder_name text NOT NULL DEFAULT 'Geral',
  is_private boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);

CREATE TABLE public.law_firm_document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  document_id uuid NOT NULL,
  version_number integer NOT NULL,
  content jsonb NOT NULL,
  title text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, document_id, version_number)
);

CREATE INDEX law_firm_documents_tenant_updated_idx ON public.law_firm_documents (tenant_id, updated_at DESC);
CREATE INDEX law_firm_documents_case_idx ON public.law_firm_documents (tenant_id, case_id);
CREATE INDEX law_firm_documents_client_idx ON public.law_firm_documents (tenant_id, client_id);
CREATE INDEX law_firm_document_versions_lookup_idx ON public.law_firm_document_versions (tenant_id, document_id, version_number DESC);

ALTER TABLE public.law_firm_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY documents_tenant_scope ON public.law_firm_documents FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));

ALTER TABLE public.law_firm_document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_document_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY document_versions_tenant_scope ON public.law_firm_document_versions FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
