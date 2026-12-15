-- 0017: Pagamentos PayPay AO (Multicaixa Express / Referência)
-- 1) Campos de suporte ao proveedor PayPay em nsiku_payment_transactions.
-- 2) Restaura as políticas RLS de nsiku_service_contracts (perdidas no rollout
--    RLS) e corrige o INSERT para permitir o checkout público (app.onboarding),
--    que a política original de 0011 restringia a platform_admin.

ALTER TABLE public.nsiku_payment_transactions
  ADD COLUMN IF NOT EXISTS provider_order_no text,
  ADD COLUMN IF NOT EXISTS payment_details jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS nsiku_payment_transactions_provider_order_idx
  ON public.nsiku_payment_transactions (provider_order_no)
  WHERE provider_order_no IS NOT NULL;

-- ─── nsiku_service_contracts: políticas RLS ──────────────────────────────────

ALTER TABLE public.nsiku_service_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_service_contracts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS contracts_read ON public.nsiku_service_contracts;
CREATE POLICY contracts_read ON public.nsiku_service_contracts
  FOR SELECT
  USING (
    lower(email) = lower(current_setting('app.user_email', true))
    OR current_setting('app.platform_admin', true) = 'on'
  );

DROP POLICY IF EXISTS contracts_insert_admin ON public.nsiku_service_contracts;
CREATE POLICY contracts_insert_admin ON public.nsiku_service_contracts
  FOR INSERT
  WITH CHECK (
    (
      current_setting('app.platform_admin', true) = 'on'
      AND status = 'active'
      AND firm_id IS NULL
    )
    OR (
      current_setting('app.onboarding', true) = 'on'
      AND lower(email) = lower(current_setting('app.user_email', true))
      AND status = 'active'
      AND firm_id IS NULL
    )
  );

DROP POLICY IF EXISTS contracts_update ON public.nsiku_service_contracts;
CREATE POLICY contracts_update ON public.nsiku_service_contracts
  FOR UPDATE
  USING (
    current_setting('app.platform_admin', true) = 'on'
    OR (
      current_setting('app.onboarding', true) = 'on'
      AND lower(email) = lower(current_setting('app.user_email', true))
      AND status = 'active'
      AND firm_id IS NULL
    )
  )
  WITH CHECK (
    current_setting('app.platform_admin', true) = 'on'
    OR (
      current_setting('app.onboarding', true) = 'on'
      AND lower(email) = lower(current_setting('app.user_email', true))
      AND status = 'consumed'
      AND firm_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.law_firms f
        WHERE f.id = nsiku_service_contracts.firm_id
          AND f.created_by = current_setting('app.user_id', true)
      )
    )
  );

GRANT SELECT, INSERT, UPDATE ON public.nsiku_service_contracts TO app_role;