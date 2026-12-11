CREATE TABLE IF NOT EXISTS public."user" (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL DEFAULT false,
  image text,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.session (
  id text PRIMARY KEY,
  "expiresAt" timestamp NOT NULL,
  token text NOT NULL UNIQUE,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text NOT NULL
);

CREATE TABLE IF NOT EXISTS public.account (
  id text PRIMARY KEY,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamp,
  "refreshTokenExpiresAt" timestamp,
  scope text,
  password text,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.verification (
  id text PRIMARY KEY,
  identifier text NOT NULL,
  value text NOT NULL,
  "expiresAt" timestamp NOT NULL,
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.law_firms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'trial')),
  plan text NOT NULL DEFAULT 'starter',
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.law_firm_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  role text NOT NULL DEFAULT 'firm_admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS session_user_id_idx ON public.session ("userId");
CREATE INDEX IF NOT EXISTS account_user_id_idx ON public.account ("userId");
CREATE INDEX IF NOT EXISTS law_firm_memberships_user_id_idx ON public.law_firm_memberships (user_id);
CREATE INDEX IF NOT EXISTS law_firm_memberships_tenant_id_idx ON public.law_firm_memberships (tenant_id);

ALTER TABLE public.law_firms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firms FORCE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_memberships FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS law_firms_isolation ON public.law_firms;
CREATE POLICY law_firms_isolation ON public.law_firms
  USING (
    id::text = current_setting('app.tenant_id', true)
    OR (
      created_by = current_setting('app.user_id', true)
      AND current_setting('app.onboarding', true) = 'on'
    )
  )
  WITH CHECK (created_by = current_setting('app.user_id', true));

DROP POLICY IF EXISTS memberships_read_scope ON public.law_firm_memberships;
CREATE POLICY memberships_read_scope ON public.law_firm_memberships
  FOR SELECT
  USING (
    tenant_id::text = current_setting('app.tenant_id', true)
    OR user_id = current_setting('app.user_id', true)
  );

DROP POLICY IF EXISTS memberships_insert_self ON public.law_firm_memberships;
CREATE POLICY memberships_insert_self ON public.law_firm_memberships
  FOR INSERT
  WITH CHECK (
    user_id = current_setting('app.user_id', true)
    AND EXISTS (
      SELECT 1 FROM public.law_firms
      WHERE id = tenant_id
        AND created_by = current_setting('app.user_id', true)
    )
  );

DROP POLICY IF EXISTS memberships_update_tenant ON public.law_firm_memberships;
CREATE POLICY memberships_update_tenant ON public.law_firm_memberships
  FOR UPDATE
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));

DROP POLICY IF EXISTS memberships_delete_tenant ON public.law_firm_memberships;
CREATE POLICY memberships_delete_tenant ON public.law_firm_memberships
  FOR DELETE
  USING (tenant_id::text = current_setting('app.tenant_id', true));
