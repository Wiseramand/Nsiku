-- 0014: Tabelas da plataforma NSIKU (planos, subscrições, pagamentos, admin, suporte, conhecimento)
-- São tabelas globais da plataforma (GL/PA) e não pertencem a um único escritório.

-- ─── nsiku_plans ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nsiku_plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  monthly_price_kz integer,
  annual_price_kz integer,
  user_limit integer,
  storage_limit_mb integer,
  ai_monthly_limit integer,
  included_modules jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS nsiku_plans_is_active_idx ON public.nsiku_plans (is_active);

ALTER TABLE public.nsiku_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_plans FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nsiku_plans' AND policyname = 'nsiku_plans_select_all'
  ) THEN
    CREATE POLICY nsiku_plans_select_all ON public.nsiku_plans
      FOR SELECT USING (is_active = true);
  END IF;
END $$;

GRANT SELECT ON public.nsiku_plans TO app_role;

-- ─── nsiku_promotions ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nsiku_promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  discount_percent integer NOT NULL,
  discount_months integer NOT NULL,
  max_firms integer,
  benefits jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'suspended')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS nsiku_promotions_code_idx ON public.nsiku_promotions (code);
CREATE INDEX IF NOT EXISTS nsiku_promotions_status_idx ON public.nsiku_promotions (status);

ALTER TABLE public.nsiku_promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_promotions FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nsiku_promotions' AND policyname = 'nsiku_promotions_platform_admin_all'
  ) THEN
    CREATE POLICY nsiku_promotions_platform_admin_all ON public.nsiku_promotions
      FOR ALL USING (current_setting('app.platform_admin', true) = 'on');
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nsiku_promotions TO app_role;

-- ─── nsiku_firm_subscriptions ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nsiku_firm_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  plan_id text NOT NULL REFERENCES public.nsiku_plans(id),
  billing_interval text NOT NULL CHECK (billing_interval IN ('monthly', 'annual')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'trial', 'cancelled', 'expired')),
  price_kz integer NOT NULL,
  currency text NOT NULL DEFAULT 'AOA',
  promotion_id uuid REFERENCES public.nsiku_promotions(id),
  discount_percent integer NOT NULL DEFAULT 0,
  current_period_start timestamptz,
  current_period_end timestamptz,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS nsiku_firm_subscriptions_firm_status_idx
  ON public.nsiku_firm_subscriptions (firm_id, status);
CREATE INDEX IF NOT EXISTS nsiku_firm_subscriptions_plan_idx
  ON public.nsiku_firm_subscriptions (plan_id);

ALTER TABLE public.nsiku_firm_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_firm_subscriptions FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nsiku_firm_subscriptions' AND policyname = 'nsiku_firm_subscriptions_tenant_scope'
  ) THEN
    CREATE POLICY nsiku_firm_subscriptions_tenant_scope ON public.nsiku_firm_subscriptions
      FOR ALL USING (
        firm_id = current_tenant_id()
        OR current_setting('app.platform_admin', true) = 'on'
      )
      WITH CHECK (
        firm_id = current_tenant_id()
        OR current_setting('app.platform_admin', true) = 'on'
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nsiku_firm_subscriptions TO app_role;

-- ─── nsiku_payment_transactions ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nsiku_payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES public.nsiku_firm_subscriptions(id),
  provider text NOT NULL,
  method text NOT NULL,
  amount_kz integer NOT NULL,
  currency text NOT NULL DEFAULT 'AOA',
  reference text NOT NULL UNIQUE,
  external_transaction_id text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'submitted', 'confirmed', 'rejected', 'cancelled')),
  payer_note text NOT NULL DEFAULT '',
  verified_by text,
  verified_at timestamptz,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS nsiku_payment_transactions_firm_status_idx
  ON public.nsiku_payment_transactions (firm_id, status);
CREATE INDEX IF NOT EXISTS nsiku_payment_transactions_reference_idx
  ON public.nsiku_payment_transactions (reference);

ALTER TABLE public.nsiku_payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_payment_transactions FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nsiku_payment_transactions' AND policyname = 'nsiku_payment_transactions_tenant_scope'
  ) THEN
    CREATE POLICY nsiku_payment_transactions_tenant_scope ON public.nsiku_payment_transactions
      FOR ALL USING (
        firm_id = current_tenant_id()
        OR current_setting('app.platform_admin', true) = 'on'
      )
      WITH CHECK (
        firm_id = current_tenant_id()
        OR current_setting('app.platform_admin', true) = 'on'
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nsiku_payment_transactions TO app_role;

-- ─── nsiku_firm_profiles ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nsiku_firm_profiles (
  firm_id uuid PRIMARY KEY REFERENCES public.law_firms(id) ON DELETE CASCADE,
  legal_name text NOT NULL DEFAULT '',
  nif text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  contact_email text NOT NULL DEFAULT '',
  province text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  website text NOT NULL DEFAULT '',
  completed_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  onboarding_completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.nsiku_firm_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_firm_profiles FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nsiku_firm_profiles' AND policyname = 'nsiku_firm_profiles_tenant_scope'
  ) THEN
    CREATE POLICY nsiku_firm_profiles_tenant_scope ON public.nsiku_firm_profiles
      FOR ALL USING (
        firm_id = current_tenant_id()
        OR current_setting('app.platform_admin', true) = 'on'
      )
      WITH CHECK (
        firm_id = current_tenant_id()
        OR current_setting('app.platform_admin', true) = 'on'
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nsiku_firm_profiles TO app_role;

-- ─── nsiku_platform_admins ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nsiku_platform_admins (
  user_id text PRIMARY KEY,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'revoked')),
  granted_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.nsiku_platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_platform_admins FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nsiku_platform_admins' AND policyname = 'nsiku_platform_admins_self_read'
  ) THEN
    CREATE POLICY nsiku_platform_admins_self_read ON public.nsiku_platform_admins
      FOR SELECT USING (user_id = current_setting('app.user_id', true));
  END IF;
END $$;

GRANT SELECT ON public.nsiku_platform_admins TO app_role;

-- ─── nsiku_platform_audit_logs ──────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nsiku_platform_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS nsiku_platform_audit_logs_admin_idx ON public.nsiku_platform_audit_logs (admin_id, created_at DESC);

ALTER TABLE public.nsiku_platform_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_platform_audit_logs FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nsiku_platform_audit_logs' AND policyname = 'nsiku_platform_audit_logs_insert_admin'
  ) THEN
    CREATE POLICY nsiku_platform_audit_logs_insert_admin ON public.nsiku_platform_audit_logs
      FOR INSERT WITH CHECK (current_setting('app.platform_admin', true) = 'on');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nsiku_platform_audit_logs' AND policyname = 'nsiku_platform_audit_logs_select_admin'
  ) THEN
    CREATE POLICY nsiku_platform_audit_logs_select_admin ON public.nsiku_platform_audit_logs
      FOR SELECT USING (current_setting('app.platform_admin', true) = 'on');
  END IF;
END $$;

GRANT SELECT, INSERT ON public.nsiku_platform_audit_logs TO app_role;
REVOKE UPDATE, DELETE ON public.nsiku_platform_audit_logs FROM app_role;

-- ─── nsiku_knowledge_articles ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nsiku_knowledge_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'Geral',
  body text NOT NULL DEFAULT '',
  is_published boolean NOT NULL DEFAULT false,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS nsiku_knowledge_articles_slug_idx ON public.nsiku_knowledge_articles (slug);
CREATE INDEX IF NOT EXISTS nsiku_knowledge_articles_published_idx ON public.nsiku_knowledge_articles (is_published);

ALTER TABLE public.nsiku_knowledge_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_knowledge_articles FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nsiku_knowledge_articles' AND policyname = 'nsiku_knowledge_articles_select_published'
  ) THEN
    CREATE POLICY nsiku_knowledge_articles_select_published ON public.nsiku_knowledge_articles
      FOR SELECT USING (is_published = true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nsiku_knowledge_articles' AND policyname = 'nsiku_knowledge_articles_platform_admin_all'
  ) THEN
    CREATE POLICY nsiku_knowledge_articles_platform_admin_all ON public.nsiku_knowledge_articles
      FOR ALL USING (current_setting('app.platform_admin', true) = 'on')
      WITH CHECK (current_setting('app.platform_admin', true) = 'on');
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nsiku_knowledge_articles TO app_role;

-- ─── nsiku_support_tickets ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nsiku_support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  created_by text NOT NULL,
  subject text NOT NULL,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  assigned_to text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE INDEX IF NOT EXISTS nsiku_support_tickets_firm_status_idx ON public.nsiku_support_tickets (firm_id, status);
CREATE INDEX IF NOT EXISTS nsiku_support_tickets_created_idx ON public.nsiku_support_tickets (created_at DESC);

ALTER TABLE public.nsiku_support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_support_tickets FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nsiku_support_tickets' AND policyname = 'nsiku_support_tickets_tenant_scope'
  ) THEN
    CREATE POLICY nsiku_support_tickets_tenant_scope ON public.nsiku_support_tickets
      FOR ALL USING (
        firm_id = current_tenant_id()
        OR current_setting('app.platform_admin', true) = 'on'
      )
      WITH CHECK (
        firm_id = current_tenant_id()
        OR current_setting('app.platform_admin', true) = 'on'
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nsiku_support_tickets TO app_role;

-- ─── nsiku_support_messages ─────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nsiku_support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.nsiku_support_tickets(id) ON DELETE CASCADE,
  firm_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  sender_id text NOT NULL,
  body text NOT NULL,
  is_internal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS nsiku_support_messages_ticket_idx ON public.nsiku_support_messages (ticket_id, created_at);
CREATE INDEX IF NOT EXISTS nsiku_support_messages_firm_idx ON public.nsiku_support_messages (firm_id, created_at DESC);

ALTER TABLE public.nsiku_support_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_support_messages FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nsiku_support_messages' AND policyname = 'nsiku_support_messages_tenant_scope'
  ) THEN
    CREATE POLICY nsiku_support_messages_tenant_scope ON public.nsiku_support_messages
      FOR ALL USING (
        firm_id = current_tenant_id()
        OR current_setting('app.platform_admin', true) = 'on'
      )
      WITH CHECK (
        firm_id = current_tenant_id()
        OR current_setting('app.platform_admin', true) = 'on'
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nsiku_support_messages TO app_role;
