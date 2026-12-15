-- 0021_ai_usage.sql
-- Contador mensal de análises IA por escritório (quota aiMonthlyLimit do plano).
-- Tabela global da plataforma, como nsiku_firm_subscriptions: sem RLS, sempre
-- filtrada por firm_id no código da aplicação.
--
-- Aplicar com role administrativa (MIGRATION_DATABASE_URL). Idempotente.

CREATE TABLE IF NOT EXISTS public.nsiku_ai_usage (
  firm_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  month char(7) NOT NULL,
  calls integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (firm_id, month)
);

GRANT SELECT, INSERT, UPDATE ON public.nsiku_ai_usage TO app_role;