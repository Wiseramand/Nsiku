-- Contratos de acesso activados pela NSIKU e fecho do fluxo de convites.
-- O contratante cria o escritório. As restantes pessoas entram por convite.

CREATE TABLE IF NOT EXISTS public.law_firm_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'associate_lawyer',
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  invited_by TEXT NOT NULL,
  accepted_by TEXT,
  accepted_at TIMESTAMP WITH TIME ZONE,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

ALTER TABLE public.law_firm_invitations
  DROP CONSTRAINT IF EXISTS law_firm_invitations_tenant_id_email_status_key;

CREATE UNIQUE INDEX IF NOT EXISTS law_firm_invitations_pending_email_idx
  ON public.law_firm_invitations (tenant_id, lower(email))
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.nsiku_service_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  plan_id TEXT NOT NULL REFERENCES public.nsiku_plans(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'consumed', 'revoked')),
  firm_id UUID REFERENCES public.law_firms(id),
  activated_by TEXT NOT NULL,
  consumed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS nsiku_service_contracts_open_email_idx
  ON public.nsiku_service_contracts (lower(email))
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS nsiku_service_contracts_email_idx
  ON public.nsiku_service_contracts (lower(email));

ALTER TABLE public.law_firm_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_invitations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_service_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nsiku_service_contracts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS invitations_tenant_manage ON public.law_firm_invitations;
CREATE POLICY invitations_tenant_manage ON public.law_firm_invitations
  FOR ALL
  USING (
    tenant_id::text = current_setting('app.tenant_id', true)
    AND current_setting('app.manage_members', true) = 'on'
  )
  WITH CHECK (
    tenant_id::text = current_setting('app.tenant_id', true)
    AND current_setting('app.manage_members', true) = 'on'
  );

DROP POLICY IF EXISTS invitations_read_by_token ON public.law_firm_invitations;
CREATE POLICY invitations_read_by_token ON public.law_firm_invitations
  FOR SELECT
  USING (
    token = current_setting('app.invitation_token', true)
    AND status = 'pending'
    AND expires_at > now()
  );

DROP POLICY IF EXISTS invitations_accept_update ON public.law_firm_invitations;
CREATE POLICY invitations_accept_update ON public.law_firm_invitations
  FOR UPDATE
  USING (
    current_setting('app.accept_invitation', true) = 'on'
    AND status = 'pending'
    AND expires_at > now()
    AND lower(email) = lower(current_setting('app.user_email', true))
    AND token = current_setting('app.invitation_token', true)
  )
  WITH CHECK (
    current_setting('app.accept_invitation', true) = 'on'
    AND lower(email) = lower(current_setting('app.user_email', true))
  );

DROP POLICY IF EXISTS memberships_insert_scoped ON public.law_firm_memberships;
CREATE POLICY memberships_insert_scoped ON public.law_firm_memberships
  FOR INSERT
  WITH CHECK (
    (
      user_id = current_setting('app.user_id', true)
      AND EXISTS (
        SELECT 1 FROM public.law_firms
        WHERE id = tenant_id
          AND created_by = current_setting('app.user_id', true)
      )
    )
    OR (
      tenant_id::text = current_setting('app.tenant_id', true)
      AND current_setting('app.manage_members', true) = 'on'
    )
    OR (
      user_id = current_setting('app.user_id', true)
      AND current_setting('app.accept_invitation', true) = 'on'
      AND EXISTS (
        SELECT 1 FROM public.law_firm_invitations i
        WHERE i.tenant_id = law_firm_memberships.tenant_id
          AND i.status = 'pending'
          AND i.expires_at > now()
          AND lower(i.email) = lower(current_setting('app.user_email', true))
          AND i.role = law_firm_memberships.role
          AND i.role <> 'firm_admin'
          AND i.token = current_setting('app.invitation_token', true)
      )
    )
  );

DROP POLICY IF EXISTS memberships_platform_read ON public.law_firm_memberships;
CREATE POLICY memberships_platform_read ON public.law_firm_memberships
  FOR SELECT
  USING (current_setting('app.platform_admin', true) = 'on');

DROP POLICY IF EXISTS member_profiles_tenant_scope ON public.law_firm_member_profiles;
CREATE POLICY member_profiles_tenant_scope ON public.law_firm_member_profiles
  FOR ALL
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (
    tenant_id::text = current_setting('app.tenant_id', true)
    OR (
      user_id = current_setting('app.user_id', true)
      AND current_setting('app.accept_invitation', true) = 'on'
      AND EXISTS (
        SELECT 1 FROM public.law_firm_invitations i
        WHERE i.tenant_id = law_firm_member_profiles.tenant_id
          AND i.status = 'pending'
          AND i.expires_at > now()
          AND lower(i.email) = lower(current_setting('app.user_email', true))
          AND i.role <> 'firm_admin'
          AND i.token = current_setting('app.invitation_token', true)
      )
    )
  );

DROP POLICY IF EXISTS law_firms_invitation_preview ON public.law_firms;
CREATE POLICY law_firms_invitation_preview ON public.law_firms
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.law_firm_invitations i
      WHERE i.tenant_id = law_firms.id
        AND i.token = current_setting('app.invitation_token', true)
        AND i.status = 'pending'
        AND i.expires_at > now()
    )
  );

DROP POLICY IF EXISTS roles_invitation_preview ON public.law_firm_roles;
CREATE POLICY roles_invitation_preview ON public.law_firm_roles
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.law_firm_invitations i
      WHERE i.tenant_id = law_firm_roles.tenant_id
        AND i.role = law_firm_roles.code
        AND i.token = current_setting('app.invitation_token', true)
        AND i.status = 'pending'
        AND i.expires_at > now()
    )
  );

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
    current_setting('app.platform_admin', true) = 'on'
    AND status = 'active'
    AND firm_id IS NULL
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
