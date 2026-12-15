-- =============================================================================
-- RLS Policies — law_firm_audit_logs (INSERT-only)
-- 1 table × 2 policies = 2 policies
--
-- UPDATE e DELETE são revogados ao nível SQL (REVOKE) + sem políticas RLS
-- para essas operações → app_role nunca as pode executar.
--
-- Idempotent: safe to run multiple times.
-- Requires: current_tenant_id() function and app_role DB role.
-- =============================================================================

-- law_firm_audit_logs: INSERT-only
-- UPDATE e DELETE são revogados ao nível SQL (REVOKE) + sem políticas RLS para essas operações

ALTER TABLE law_firm_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE law_firm_audit_logs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_select ON law_firm_audit_logs;
DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_insert ON law_firm_audit_logs;
DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_update ON law_firm_audit_logs;
DROP POLICY IF EXISTS tenant_isolation_law_firm_audit_logs_delete ON law_firm_audit_logs;

-- SELECT: membros podem ver os seus logs
CREATE POLICY tenant_isolation_law_firm_audit_logs_select ON law_firm_audit_logs
  FOR SELECT
  USING ("tenant_id" = current_tenant_id());

-- INSERT: aplicação insere eventos de auditoria
CREATE POLICY tenant_isolation_law_firm_audit_logs_insert ON law_firm_audit_logs
  FOR INSERT
  WITH CHECK ("tenant_id" = current_tenant_id());

-- UPDATE e DELETE: NÃO criar policies → operações sempre negadas para app_role
-- Revogar explicitamente ao nível SQL:
GRANT SELECT, INSERT ON law_firm_audit_logs TO app_role;
REVOKE UPDATE, DELETE ON law_firm_audit_logs FROM app_role;

-- =============================================================================
-- END OF FILE
-- Table covered (1 audit):
--   law_firm_audit_logs  — SELECT + INSERT only; UPDATE/DELETE revoked at SQL level
-- =============================================================================
