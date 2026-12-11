-- 0008: Pro suite (Timesheet & Correspondence Protocol)

CREATE TABLE IF NOT EXISTS public.law_firm_time_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  client_id uuid,
  case_id uuid,
  description text NOT NULL,
  work_date date NOT NULL,
  duration_minutes integer NOT NULL CHECK (duration_minutes > 0),
  hourly_rate numeric(18,2) NOT NULL DEFAULT 0 CHECK (hourly_rate >= 0),
  billable boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'unbilled' CHECK (status IN ('unbilled', 'billed', 'non_billable')),
  invoice_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS law_firm_time_entries_tenant_date_idx
  ON public.law_firm_time_entries (tenant_id, work_date DESC);

ALTER TABLE public.law_firm_time_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_time_entries FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_time_entries' AND policyname = 'time_entries_tenant_scope'
  ) THEN
    CREATE POLICY time_entries_tenant_scope ON public.law_firm_time_entries
      FOR ALL USING (tenant_id::text = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.law_firm_correspondence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  protocol_number text NOT NULL,
  direction text NOT NULL DEFAULT 'outgoing' CHECK (direction IN ('incoming', 'outgoing')),
  subject text NOT NULL,
  counterparty text NOT NULL,
  channel text NOT NULL DEFAULT 'hand_delivered',
  external_reference text,
  client_id uuid,
  case_id uuid,
  recorded_date date NOT NULL,
  status text NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'pending_reply', 'replied', 'archived')),
  notes text NOT NULL DEFAULT '',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT law_firm_correspondence_protocol_unique UNIQUE (tenant_id, protocol_number)
);

CREATE INDEX IF NOT EXISTS law_firm_correspondence_tenant_date_idx
  ON public.law_firm_correspondence (tenant_id, recorded_date DESC);

ALTER TABLE public.law_firm_correspondence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_correspondence FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'law_firm_correspondence' AND policyname = 'correspondence_tenant_scope'
  ) THEN
    CREATE POLICY correspondence_tenant_scope ON public.law_firm_correspondence
      FOR ALL USING (tenant_id::text = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
  END IF;
END $$;
