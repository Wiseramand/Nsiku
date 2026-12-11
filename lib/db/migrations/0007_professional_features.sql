-- 0007: Professional features
-- 1. Intern tracking, bar card (cédula), evaluation & patrono on member profiles
-- 2. Office document reference on documents
-- 3. Office document templates
-- 4. Custom firm legislation library items

ALTER TABLE public.law_firm_member_profiles
  ADD COLUMN IF NOT EXISTS patrono_user_id text,
  ADD COLUMN IF NOT EXISTS bar_card_number text,
  ADD COLUMN IF NOT EXISTS bar_card_issued_at date,
  ADD COLUMN IF NOT EXISTS internship_duration_months integer NOT NULL DEFAULT 24,
  ADD COLUMN IF NOT EXISTS internship_evaluation_status text NOT NULL DEFAULT 'in_progress',
  ADD COLUMN IF NOT EXISTS internship_evaluation_notes text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS internship_evaluated_at timestamptz;

ALTER TABLE public.law_firm_documents
  ADD COLUMN IF NOT EXISTS office_reference text;

CREATE UNIQUE INDEX IF NOT EXISTS law_firm_documents_tenant_office_ref_idx
  ON public.law_firm_documents (tenant_id, office_reference)
  WHERE office_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.law_firm_document_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'Geral',
  description text NOT NULL DEFAULT '',
  content jsonb NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS law_firm_document_templates_tenant_idx
  ON public.law_firm_document_templates (tenant_id, category, title);

ALTER TABLE public.law_firm_document_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_document_templates FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_document_templates' AND policyname = 'document_templates_tenant_scope'
  ) THEN
    CREATE POLICY document_templates_tenant_scope ON public.law_firm_document_templates
      FOR ALL USING (tenant_id::text = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.law_firm_legislation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  diploma_code text NOT NULL,
  title text NOT NULL,
  area_of_law text NOT NULL DEFAULT 'Geral',
  summary text NOT NULL DEFAULT '',
  articles_text text NOT NULL DEFAULT '',
  source_url text,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS law_firm_legislation_items_tenant_idx
  ON public.law_firm_legislation_items (tenant_id, area_of_law, title);

ALTER TABLE public.law_firm_legislation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_legislation_items FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_legislation_items' AND policyname = 'legislation_items_tenant_scope'
  ) THEN
    CREATE POLICY legislation_items_tenant_scope ON public.law_firm_legislation_items
      FOR ALL USING (tenant_id::text = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
  END IF;
END $$;
