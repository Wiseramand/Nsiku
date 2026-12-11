-- 0009: Archives repository & Firm branding profile (logo, header, footer)

ALTER TABLE public.law_firms
  ADD COLUMN IF NOT EXISTS nif text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS logo_data_url text,
  ADD COLUMN IF NOT EXISTS header_text text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS footer_text text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.law_firm_archives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  client_id uuid,
  case_id uuid,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'Geral',
  file_name text NOT NULL,
  mime_type text NOT NULL,
  file_size integer NOT NULL CHECK (file_size > 0),
  storage_url text,
  file_data_base64 text,
  notes text NOT NULL DEFAULT '',
  uploaded_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS law_firm_archives_tenant_client_idx
  ON public.law_firm_archives (tenant_id, client_id, created_at DESC);

ALTER TABLE public.law_firm_archives ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_archives FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_archives' AND policyname = 'archives_tenant_scope'
  ) THEN
    CREATE POLICY archives_tenant_scope ON public.law_firm_archives
      FOR ALL USING (tenant_id::text = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
  END IF;
END $$;
