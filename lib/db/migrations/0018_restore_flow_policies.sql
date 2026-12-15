-- 0018_restore_flow_policies.sql
-- Restaura políticas de fluxo perdidas quando a unificação RLS (tenant_isolation_*)
-- substituiu as políticas da migração 0011, e adiciona a auto-leitura do acesso
-- ao portal do cliente (em falta desde a 0013).
--
-- Sintomas corrigidos:
--   * /convite/[token] mostrava sempre "convite não disponível" (leitura por token bloqueada).
--   * /portal redireccionava sempre para /workspace (acesso do cliente invisível por RLS).
--   * Contagem de membros no platform-admin devolvia sempre 0.
--
-- Aplicar com role administrativa (MIGRATION_DATABASE_URL). Idempotente.

-- ─── Convites de equipa: leitura por token (página e aceitação) ───────────────
DROP POLICY IF EXISTS invitations_read_by_token ON public.law_firm_invitations;
CREATE POLICY invitations_read_by_token ON public.law_firm_invitations
  FOR SELECT
  USING (
    token = current_setting('app.invitation_token', true)
    AND status = 'pending'
    AND expires_at > now()
  );

-- ─── Papéis: pré-visualização do nome do papel no convite ─────────────────────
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

-- ─── Portal do cliente: o próprio utilizador lê o seu acesso activo ───────────
DROP POLICY IF EXISTS portal_access_self_read ON public.law_firm_client_portal_access;
CREATE POLICY portal_access_self_read ON public.law_firm_client_portal_access
  FOR SELECT
  USING (
    user_id = current_setting('app.user_id', true)
    AND status = 'active'
  );

-- ─── Platform admin: leitura global de memberships (contagens/consolas) ───────
DROP POLICY IF EXISTS memberships_platform_read ON public.law_firm_memberships;
CREATE POLICY memberships_platform_read ON public.law_firm_memberships
  FOR SELECT
  USING (current_setting('app.platform_admin', true) = 'on');