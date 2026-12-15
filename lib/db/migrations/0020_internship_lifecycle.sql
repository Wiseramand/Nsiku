-- 0020_internship_lifecycle.sql
-- Ciclo de vida do estágio:
--   * data de início própria (separada da data da cédula);
--   * campos de estágio capturados no convite e aplicados ao perfil na aceitação;
--   * índice para a vista "Os meus estagiários" do patrono.
-- A promoção automática a advogado reutiliza as políticas RLS existentes
-- (memberships_update_tenant, member_profiles_tenant_scope, notifications_tenant_scope).
--
-- Aplicar com role administrativa (MIGRATION_DATABASE_URL). Idempotente.

ALTER TABLE public.law_firm_member_profiles
  ADD COLUMN IF NOT EXISTS internship_started_at date;

ALTER TABLE public.law_firm_invitations
  ADD COLUMN IF NOT EXISTS internship_started_at date,
  ADD COLUMN IF NOT EXISTS bar_card_number text,
  ADD COLUMN IF NOT EXISTS patrono_user_id text,
  ADD COLUMN IF NOT EXISTS internship_duration_months integer;

CREATE INDEX IF NOT EXISTS law_firm_member_profiles_patrono_idx
  ON public.law_firm_member_profiles (tenant_id, patrono_user_id)
  WHERE patrono_user_id IS NOT NULL;