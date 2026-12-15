-- NSIKU RLS Phase 3 — Fase 1: PostgreSQL Setup (Tasks 1-4)
-- Data: 11 de dezembro de 2026
-- Ambiente: DESENVOLVIMENTO/TESTES (NÃO PRODUÇÃO)
-- Executar como: superuser (postgres)

-- ============================================================================
-- Task 1: Criar app_role com privilégios limitados
-- ============================================================================
-- Verificação: app_role deve ser non-superuser; sem BYPASSRLS
-- Status: Reversível com DROP ROLE app_role;

-- Remover role anterior se existir (idempotente)
DROP ROLE IF EXISTS app_role;

-- Criar role de aplicação
CREATE ROLE app_role WITH LOGIN PASSWORD 'app_secure_password_placeholder_change_me';

-- Configuração de segurança
ALTER ROLE app_role SET search_path = public;

-- Negar privilégios perigosos (já negados por padrão, mas explícito)
ALTER ROLE app_role NOLOGIN;  -- Desabilitar login directo; apenas via Neon connection string
ALTER ROLE app_role SET log_statement = 'all';  -- Auditoria (opcional)

-- Reabilitar login para app (necessário)
ALTER ROLE app_role WITH LOGIN;

-- Verificação
SELECT usename, usesuper, usecreatedb, usecreaterole, usecanlogin FROM pg_user WHERE usename = 'app_role';
-- Esperado: (app_role, f, f, f, t)

-- ============================================================================
-- Task 2: Criar funções helper
-- ============================================================================
-- Verificação: 2 funções devem existir
-- Status: Reversível com DROP FUNCTION

-- Função 1: Obter tenant_id actual (NULL se não SET)
CREATE OR REPLACE FUNCTION current_tenant_id()
RETURNS uuid AS \$\$
  SELECT current_setting('app.tenant_id', true)::uuid;
\$\$ LANGUAGE sql STABLE;

-- Função 2: Validar que tenant existe
CREATE OR REPLACE FUNCTION validate_tenant_exists(p_tenant_id uuid)
RETURNS boolean AS \$\$
  SELECT EXISTS (SELECT 1 FROM law_firms WHERE id = p_tenant_id);
\$\$ LANGUAGE sql STABLE;

-- Verificação
SELECT proname, pronargs FROM pg_proc WHERE proname IN ('current_tenant_id', 'validate_tenant_exists');
-- Esperado: 2 rows

-- ============================================================================
-- Task 3: GRANT SELECT em law_firms e law_firm_memberships (pré-RLS)
-- ============================================================================
-- Verificação: app_role deve conseguir SELECT
-- Status: Reversível com REVOKE

-- Permitir SELECT em tabelas de validação
GRANT SELECT ON law_firms TO app_role;
GRANT SELECT ON law_firm_memberships TO app_role;
GRANT USAGE ON SCHEMA public TO app_role;

-- Verificação
SELECT grantee, privilege_type, is_grantable FROM information_schema.table_privileges
WHERE table_name IN ('law_firms', 'law_firm_memberships') AND grantee = 'app_role';
-- Esperado: 2 rows (SELECT para cada tabela)

-- ============================================================================
-- Task 4: GRANT SELECT em law_firm_roles (pré-RLS; para validação de roles)
-- ============================================================================
-- Verificação: app_role deve conseguir SELECT
-- Status: Reversível com REVOKE

GRANT SELECT ON law_firm_roles TO app_role;
GRANT SELECT ON law_firm_audit_logs TO app_role;  -- Leitura de audit (pré-RLS)

-- ============================================================================
-- RESUMO DE VERIFICAÇÃO
-- ============================================================================
-- Executar as queries abaixo para confirmar sucesso:

-- 1. Verificar app_role criada
SELECT usename, usesuper, usecreatedb FROM pg_user WHERE usename = 'app_role';

-- 2. Verificar funções criadas
SELECT proname FROM pg_proc WHERE proname IN ('current_tenant_id', 'validate_tenant_exists') ORDER BY proname;

-- 3. Verificar privilégios GRANT
SELECT table_name, privilege_type FROM information_schema.table_privileges 
WHERE grantee = 'app_role' ORDER BY table_name;

-- 4. Testar função current_tenant_id() (deve retornar NULL)
SELECT current_tenant_id();

-- 5. Testar função validate_tenant_exists() (deve retornar false para UUID falsa)
SELECT validate_tenant_exists('00000000-0000-0000-0000-000000000000'::uuid);

