CREATE UNIQUE INDEX IF NOT EXISTS law_firm_clients_id_tenant_unique_idx ON public.law_firm_clients (id, tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS law_firm_cases_id_tenant_unique_idx ON public.law_firm_cases (id, tenant_id);

CREATE TABLE public.law_firm_financial_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  record_type text NOT NULL CHECK (record_type IN ('invoice', 'expense', 'payment')),
  reference text NOT NULL,
  description text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'AOA' CHECK (currency ~ '^[A-Z]{3}$'),
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('draft', 'issued', 'paid', 'partial', 'pending', 'cancelled')),
  client_id uuid,
  case_id uuid,
  related_invoice_id uuid,
  due_date date,
  issued_at date NOT NULL DEFAULT CURRENT_DATE,
  paid_at date,
  payment_method text,
  counterparty text,
  notes text NOT NULL DEFAULT '',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT law_firm_financial_records_reference_tenant_unique UNIQUE (tenant_id, reference),
  CONSTRAINT law_firm_financial_records_id_tenant_unique UNIQUE (id, tenant_id),
  CONSTRAINT law_firm_financial_records_client_tenant_fk FOREIGN KEY (client_id, tenant_id) REFERENCES public.law_firm_clients(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT law_firm_financial_records_case_tenant_fk FOREIGN KEY (case_id, tenant_id) REFERENCES public.law_firm_cases(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT law_firm_financial_records_invoice_tenant_fk FOREIGN KEY (related_invoice_id, tenant_id) REFERENCES public.law_firm_financial_records(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT law_firm_financial_records_payment_link_check CHECK ((record_type = 'payment' AND related_invoice_id IS NOT NULL) OR (record_type <> 'payment' AND related_invoice_id IS NULL))
);

CREATE INDEX law_firm_financial_records_tenant_type_date_idx ON public.law_firm_financial_records (tenant_id, record_type, issued_at DESC);
CREATE INDEX law_firm_financial_records_tenant_status_idx ON public.law_firm_financial_records (tenant_id, status, due_date);
CREATE INDEX law_firm_financial_records_invoice_payments_idx ON public.law_firm_financial_records (tenant_id, related_invoice_id, record_type) WHERE related_invoice_id IS NOT NULL;

ALTER TABLE public.law_firm_financial_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_financial_records FORCE ROW LEVEL SECURITY;
CREATE POLICY financial_records_tenant_scope ON public.law_firm_financial_records FOR ALL USING (tenant_id::text = current_setting('app.tenant_id', true)) WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
