import { neon } from '@neondatabase/serverless'
import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })
const owner = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED)

console.log('=== TAREFA 2: arquitectura de validação (SECURITY DEFINER) ===')

await owner`ALTER TABLE law_firm_memberships FORCE ROW LEVEL SECURITY`
await owner`ALTER TABLE law_firm_member_profiles FORCE ROW LEVEL SECURITY`
console.log('FORCE RLS (re)aplicado em law_firm_memberships e law_firm_member_profiles')

await owner`
  CREATE OR REPLACE FUNCTION validate_tenant_exists(p_tenant_id uuid)
  RETURNS boolean AS $$
    SELECT EXISTS (SELECT 1 FROM law_firms WHERE id = p_tenant_id);
  $$ LANGUAGE sql STABLE SECURITY DEFINER
`
console.log('validate_tenant_exists(): SECURITY DEFINER')

await owner`
  CREATE OR REPLACE FUNCTION validate_membership_active(p_tenant uuid, p_user text)
  RETURNS text AS $$
    DECLARE s text;
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM law_firm_memberships m
        WHERE m.tenant_id = p_tenant AND m.user_id = p_user
      ) THEN
        RETURN 'not_member';
      END IF;
      SELECT p.status INTO s
      FROM law_firm_member_profiles p
      WHERE p.tenant_id = p_tenant AND p.user_id = p_user
      LIMIT 1;
      IF s IS NULL OR s <> 'active' THEN
        RETURN 'inactive';
      END IF;
      RETURN 'member_active';
    END;
  $$ LANGUAGE plpgsql STABLE SECURITY DEFINER
`
console.log('validate_membership_active(): SECURITY DEFINER')

await owner`
  CREATE OR REPLACE FUNCTION app_insert_audit_log(
    p_tenant uuid, p_actor text, p_action text, p_entity_type text,
    p_entity_id uuid, p_details jsonb
  ) RETURNS void AS $$
    INSERT INTO law_firm_audit_logs
      (tenant_id, actor_user_id, action, entity_type, entity_id, details)
    VALUES
      (p_tenant, p_actor, p_action, p_entity_type, p_entity_id, COALESCE(p_details, '{}'::jsonb));
  $$ LANGUAGE sql SECURITY DEFINER
`
console.log('app_insert_audit_log(): SECURITY DEFINER (INSERT-only)')

console.log('\n=== TAREFA 3: law_firm_invitations ===')
const exists = await owner`SELECT 1 AS x FROM information_schema.tables WHERE table_name = 'law_firm_invitations'`
console.log('tabela presente na BD antes: ' + (exists.length ? 'SIM' : 'NÃO'))

await owner`
  CREATE TABLE IF NOT EXISTS law_firm_invitations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    email text NOT NULL,
    role text NOT NULL DEFAULT 'associate_lawyer',
    token text NOT NULL UNIQUE,
    status text NOT NULL DEFAULT 'pending',
    invited_by text NOT NULL,
    accepted_by text,
    accepted_at timestamptz,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )
`
console.log('CREATE TABLE IF NOT EXISTS law_firm_invitations: ok')

await owner`ALTER TABLE law_firm_invitations ENABLE ROW LEVEL SECURITY`
await owner`ALTER TABLE law_firm_invitations FORCE ROW LEVEL SECURITY`
await owner`DROP POLICY IF EXISTS tenant_isolation_law_firm_invitations_select ON law_firm_invitations`
await owner`DROP POLICY IF EXISTS tenant_isolation_law_firm_invitations_insert ON law_firm_invitations`
await owner`DROP POLICY IF EXISTS tenant_isolation_law_firm_invitations_update ON law_firm_invitations`
await owner`DROP POLICY IF EXISTS tenant_isolation_law_firm_invitations_delete ON law_firm_invitations`
await owner`CREATE POLICY tenant_isolation_law_firm_invitations_select ON law_firm_invitations FOR SELECT USING (tenant_id = current_tenant_id())`
await owner`CREATE POLICY tenant_isolation_law_firm_invitations_insert ON law_firm_invitations FOR INSERT WITH CHECK (tenant_id = current_tenant_id())`
await owner`CREATE POLICY tenant_isolation_law_firm_invitations_update ON law_firm_invitations FOR UPDATE USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())`
await owner`CREATE POLICY tenant_isolation_law_firm_invitations_delete ON law_firm_invitations FOR DELETE USING (tenant_id = current_tenant_id())`
await owner`GRANT SELECT, INSERT, UPDATE, DELETE ON law_firm_invitations TO app_role`
console.log('4 políticas RLS + GRANT aplicados a law_firm_invitations')

const invCnt = await owner`SELECT COUNT(*)::int AS n FROM pg_policies WHERE tablename = 'law_firm_invitations' AND policyname LIKE 'tenant_isolation_%'`
const total = await owner`SELECT COUNT(*)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`
const tablesWithRls = await owner`SELECT COUNT(DISTINCT tablename)::int AS n FROM pg_policies WHERE policyname LIKE 'tenant_isolation_%'`
console.log(`políticas em law_firm_invitations: ${invCnt[0].n} (expect 4)`)
console.log(`TOTAL de políticas tenant_isolation_*: ${total[0].n}`)
console.log(`tabelas com RLS: ${tablesWithRls[0].n}`)

console.log('\n=== Verificações de comportamento ===')
const ownerSel = await owner`SELECT COUNT(*)::int AS n FROM law_firm_memberships`
console.log(`owner SELECT law_firm_memberships sem contexto: ${ownerSel[0].n} rows (BYPASSRLS)`)
const fnFake = await owner`SELECT validate_membership_active('00000000-0000-0000-0000-000000000000'::uuid, 'nobody') AS r`
console.log(`validate_membership_active(tenant fake): ${fnFake[0].r} (expect not_member)`)
const fnTenant = await owner`SELECT validate_tenant_exists('00000000-0000-0000-0000-000000000000'::uuid) AS r`
console.log(`validate_tenant_exists(fake): ${fnTenant[0].r} (expect false)`)

// app_role: RLS bloqueia leitura de memberships sem contexto; funções de validação executam
const baseUrl = new URL(process.env.DATABASE_URL_UNPOOLED)
baseUrl.username = 'app_role'
baseUrl.password = process.env.APP_ROLE_PASSWORD!
const app = neon(baseUrl.toString())
const appMe = await app`SELECT current_user AS u, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypass`
console.log(`app_role connection: user=${appMe[0].u} bypassrls=${appMe[0].bypass}`)
const appMbr = await app`SELECT COUNT(*)::int AS n FROM law_firm_memberships`
console.log(`app_role SELECT law_firm_memberships sem contexto: ${appMbr[0].n} rows (expect 0 — RLS aplicada)`)
const appFn = await app`SELECT validate_membership_active('00000000-0000-0000-0000-000000000000'::uuid, 'nobody') AS r`
console.log(`app_role executa validate_membership_active(fake): ${appFn[0].r} (expect not_member)`)

// app_role: auditoria INSERT via função funciona; UPDATE/DELETE continuam negados
await app`SELECT app_insert_audit_log('0c167b88-6b38-41b1-b848-550e9ea9c51a'::uuid, '_t3check', 't3_audit_check', 'test', NULL, '{}'::jsonb)`
const ins = await owner`SELECT id FROM law_firm_audit_logs WHERE actor_user_id = '_t3check' LIMIT 1`
console.log('app_role INSERT audit via app_insert_audit_log: registado (id ' + (ins[0] ? ins[0].id : 'n/a') + ')')
let updRejected = false
try { await app`UPDATE law_firm_audit_logs SET action = 'tampered' WHERE actor_user_id = '_t3check'` }
catch (e) { updRejected = true }
console.log('app_role UPDATE audit_logs rejeitado: ' + (updRejected ? 'SIM' : 'NAO'))
let delRejected = false
try { await app`DELETE FROM law_firm_audit_logs WHERE actor_user_id = '_t3check'` }
catch (e) { delRejected = true }
console.log('app_role DELETE audit_logs rejeitado: ' + (delRejected ? 'SIM' : 'NAO'))
await owner`DELETE FROM law_firm_audit_logs WHERE actor_user_id = '_t3check'`
console.log('linha de verificação removida (owner)')
