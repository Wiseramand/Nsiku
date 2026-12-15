import { neon, sql } from '@neondatabase/serverless'
import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })
const owner = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED)

console.log('=== FASE 4/5: privilégios mínimos + funções endurecidas ===')

// 4.1 Política SELECT own-user para law_firm_memberships (leitura fora de contexto tenant:
//     onboarding/pagamento/workspace-context validam membership do utilizador autenticado)
await owner`DROP POLICY IF EXISTS tenant_isolation_law_firm_memberships_select_own_user ON law_firm_memberships`
await owner`
  CREATE POLICY tenant_isolation_law_firm_memberships_select_own_user ON law_firm_memberships
  FOR SELECT
  USING (
    current_tenant_id() IS NULL
    AND user_id = current_setting('app.user_id', true)
  )
`
console.log('policy own-user (memberships SELECT sem tenant) criada — total de políticas passará a 139')

// 4.2 Grants mínimos nas tabelas sem RLS (conforme operações reais da aplicação)
const grants = [
  ['user',                    ['SELECT','INSERT','UPDATE','DELETE']],
  ['session',                 ['SELECT','INSERT','UPDATE','DELETE']],
  ['account',                 ['SELECT','INSERT','UPDATE','DELETE']],
  ['verification',            ['SELECT','INSERT','UPDATE','DELETE']],
  ['law_firms',               ['SELECT','INSERT','UPDATE']],
  ['nsiku_plans',             ['SELECT','INSERT','UPDATE']],
  ['nsiku_promotions',        ['SELECT','INSERT','UPDATE']],
  ['nsiku_knowledge_articles',['SELECT','INSERT','UPDATE']],
  ['nsiku_platform_admins',   ['SELECT']],
  ['nsiku_platform_audit_logs',['SELECT','INSERT']],
  ['nsiku_firm_profiles',    ['SELECT','INSERT','UPDATE']],
  ['nsiku_service_contracts', ['SELECT','INSERT','UPDATE']],
  ['nsiku_firm_subscriptions',['SELECT','INSERT','UPDATE']],
  ['nsiku_payment_transactions',['SELECT','INSERT','UPDATE']],
  ['nsiku_support_tickets',  ['SELECT','INSERT','UPDATE']],
  ['nsiku_support_messages',  ['SELECT','INSERT']],
]
for (const [table, privs] of grants) {
  await owner(`GRANT ${privs.join(', ')} ON ${table} TO app_role`)
}
console.log(`grants mínimos aplicados a ${grants.length} tabelas sem RLS`)

// 4.3 Funções endurecidas: search_path fixo + qualificação public.* + EXECUTE restrito
await owner`
  CREATE OR REPLACE FUNCTION public.current_tenant_id()
  RETURNS uuid AS $$
    DECLARE v text;
    BEGIN
      v := current_setting('app.tenant_id', true);
      IF v IS NULL OR v = '' THEN RETURN NULL; END IF;
      RETURN v::uuid;
    EXCEPTION WHEN OTHERS THEN RETURN NULL;
    END;
  $$ LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public
`
await owner`
  CREATE OR REPLACE FUNCTION public.validate_tenant_exists(p_tenant_id uuid)
  RETURNS boolean AS $$
    SELECT EXISTS (SELECT 1 FROM public.law_firms WHERE id = p_tenant_id);
  $$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
`
await owner`
  CREATE OR REPLACE FUNCTION public.validate_membership_active(p_tenant uuid, p_user text)
  RETURNS text AS $$
    DECLARE s text;
    BEGIN
      IF p_user IS NULL OR p_user = '' THEN RETURN 'not_member'; END IF;
      IF NOT EXISTS (
        SELECT 1 FROM public.law_firm_memberships m
        WHERE m.tenant_id = p_tenant AND m.user_id = p_user
      ) THEN RETURN 'not_member'; END IF;
      SELECT p.status INTO s FROM public.law_firm_member_profiles p
      WHERE p.tenant_id = p_tenant AND p.user_id = p_user LIMIT 1;
      IF s IS NULL OR s <> 'active' THEN RETURN 'inactive'; END IF;
      RETURN 'member_active';
    END;
  $$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
`
await owner`
  CREATE OR REPLACE FUNCTION public.app_insert_audit_log(
    p_tenant uuid, p_actor text, p_action text, p_entity_type text,
    p_entity_id uuid, p_details jsonb
  ) RETURNS void AS $$
    INSERT INTO public.law_firm_audit_logs
      (tenant_id, actor_user_id, action, entity_type, entity_id, details)
    VALUES
      (p_tenant, p_actor, p_action, p_entity_type, p_entity_id, COALESCE(p_details, '{}'::jsonb));
  $$ LANGUAGE sql SECURITY DEFINER SET search_path = public
`
for (const fn of ['current_tenant_id()','validate_tenant_exists(uuid)','validate_membership_active(uuid, text)','app_insert_audit_log(uuid, text, text, text, uuid, jsonb)']) {
  await owner(`REVOKE EXECUTE ON FUNCTION ${fn} FROM PUBLIC`)
  await owner(`GRANT EXECUTE ON FUNCTION ${fn} TO app_role`)
}
console.log('funções recreate com SET search_path=public + EXECUTE restrito a app_role')

// 4.4 Verificações de privilégios
const roles = await owner`SELECT rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname IN ('app_role','neondb_owner') ORDER BY rolname`
for (const r of roles) console.log(`${r.rolname}: super=${r.rolsuper} bypassrls=${r.rolbypassrls} createdb=${r.rolcreatedb} createrole=${r.rolcreaterole}`)

const ddl = await owner`
  SELECT
    has_database_privilege('app_role', current_database(), 'CREATE') AS db_create,
    has_schema_privilege('app_role', 'public', 'CREATE') AS schema_create,
    has_schema_privilege('app_role', 'public', 'USAGE') AS schema_usage
`
console.log('DDL app_role: db_create=' + ddl[0].db_create + ' schema_create=' + ddl[0].schema_create + ' schema_usage=' + ddl[0].schema_usage)

const counts = await owner`SELECT COUNT(*)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`
const tbls = await owner`SELECT COUNT(DISTINCT tablename)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`
console.log('políticas tenant_isolation_*: ' + counts[0].n + ' em ' + tbls[0].n + ' tabelas (expect 139/35)')

const execAcl = await owner`
  SELECT p.proname, array_to_string(array_agg(distinct r.grantee::text), ',') AS grantees
  FROM pg_proc p
  JOIN information_schema.role_routine_grants r ON r.routine_name = p.proname AND r.specific_schema = 'public'
  WHERE p.proname IN ('validate_tenant_exists','validate_membership_active','app_insert_audit_log')
  GROUP BY p.proname ORDER BY p.proname
`
for (const f of execAcl) console.log('EXECUTE ' + f.proname + ': ' + f.grantees)
