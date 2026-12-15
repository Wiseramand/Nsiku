-- 0019_client_portal_invites.sql
-- Acesso simplificado ao portal do cliente: o escritório gera um link por
-- cliente; o cliente abre o link, define apenas a palavra-passe e entra no
-- portal (conta criada e acesso activado no mesmo passo).
--
-- Aplicar com role administrativa (MIGRATION_DATABASE_URL). Idempotente.

CREATE TABLE IF NOT EXISTS public.law_firm_client_portal_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.law_firms(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.law_firm_clients(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending',
  created_by text NOT NULL,
  accepted_by text,
  accepted_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS law_firm_client_portal_invites_tenant_client_idx
  ON public.law_firm_client_portal_invites (tenant_id, client_id);

ALTER TABLE public.law_firm_client_portal_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_client_portal_invites FORCE ROW LEVEL SECURITY;

-- Gestão pelo escritório (contexto de tenant).
DROP POLICY IF EXISTS tenant_isolation_law_firm_client_portal_invites_select ON public.law_firm_client_portal_invites;
CREATE POLICY tenant_isolation_law_firm_client_portal_invites_select ON public.law_firm_client_portal_invites
  FOR SELECT USING (tenant_id = current_tenant_id());
DROP POLICY IF EXISTS tenant_isolation_law_firm_client_portal_invites_insert ON public.law_firm_client_portal_invites;
CREATE POLICY tenant_isolation_law_firm_client_portal_invites_insert ON public.law_firm_client_portal_invites
  FOR INSERT WITH CHECK (tenant_id = current_tenant_id());
DROP POLICY IF EXISTS tenant_isolation_law_firm_client_portal_invites_update ON public.law_firm_client_portal_invites;
CREATE POLICY tenant_isolation_law_firm_client_portal_invites_update ON public.law_firm_client_portal_invites
  FOR UPDATE USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id());
DROP POLICY IF EXISTS tenant_isolation_law_firm_client_portal_invites_delete ON public.law_firm_client_portal_invites;
CREATE POLICY tenant_isolation_law_firm_client_portal_invites_delete ON public.law_firm_client_portal_invites
  FOR DELETE USING (tenant_id = current_tenant_id());

-- Leitura pública limitada ao token (página /portal/convite/[token]).
-- Nota: o USING de políticas SELECT também é aplicado à linha nova num UPDATE;
-- por isso a linha aceite tem de continuar visível para quem a aceitou.
DROP POLICY IF EXISTS portal_invites_read_by_token ON public.law_firm_client_portal_invites;
CREATE POLICY portal_invites_read_by_token ON public.law_firm_client_portal_invites
  FOR SELECT
  USING (
    token = current_setting('app.portal_invite_token', true)
    AND (
      (status = 'pending' AND expires_at > now())
      OR (status = 'accepted' AND accepted_by = current_setting('app.user_id', true))
    )
  );

-- Pré-visualização da ficha do cliente (nome/e-mail) através do token.
DROP POLICY IF EXISTS clients_portal_invite_preview ON public.law_firm_clients;
CREATE POLICY clients_portal_invite_preview ON public.law_firm_clients
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.law_firm_client_portal_invites i
      WHERE i.client_id = law_firm_clients.id
        AND i.tenant_id = law_firm_clients.tenant_id
        AND i.token = current_setting('app.portal_invite_token', true)
        AND i.status = 'pending'
        AND i.expires_at > now()
    )
  );

-- Aceitação: criar o próprio acesso ao portal com um token válido.
DROP POLICY IF EXISTS portal_access_invite_insert ON public.law_firm_client_portal_access;
CREATE POLICY portal_access_invite_insert ON public.law_firm_client_portal_access
  FOR INSERT
  WITH CHECK (
    current_setting('app.accept_portal_invite', true) = 'on'
    AND user_id = current_setting('app.user_id', true)
    AND status = 'active'
    AND EXISTS (
      SELECT 1 FROM public.law_firm_client_portal_invites i
      WHERE i.token = current_setting('app.portal_invite_token', true)
        AND i.tenant_id = law_firm_client_portal_access.tenant_id
        AND i.client_id = law_firm_client_portal_access.client_id
        AND i.status = 'pending'
        AND i.expires_at > now()
    )
  );

-- Aceitação: marcar o convite como aceite pelo próprio utilizador.
DROP POLICY IF EXISTS portal_invites_accept_update ON public.law_firm_client_portal_invites;
CREATE POLICY portal_invites_accept_update ON public.law_firm_client_portal_invites
  FOR UPDATE
  USING (
    token = current_setting('app.portal_invite_token', true)
    AND status = 'pending'
    AND expires_at > now()
  )
  WITH CHECK (
    token = current_setting('app.portal_invite_token', true)
    AND status = 'accepted'
    AND accepted_by = current_setting('app.user_id', true)
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.law_firm_client_portal_invites TO app_role;