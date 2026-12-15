import { neon } from '@neondatabase/serverless'
import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })
const owner = neon(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED)

console.log('=== DIAGNÓSTICO DE ROLES (TAREFA 2) ===')
const me = await owner`SELECT current_user, session_user`
console.log('owner connection:', JSON.stringify(me[0]))

const roles = await owner`SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname IN ('neondb_owner','app_role') ORDER BY rolname`
for (const r of roles) console.log(`${r.rolname}: rolsuper=${r.rolsuper} rolbypassrls=${r.rolbypassrls}`)

const tbls = await owner`SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname IN ('law_firms','law_firm_memberships','law_firm_member_profiles','law_firm_audit_logs','law_firm_departments') ORDER BY relname`
console.log('\nEstado RLS:')
for (const t of tbls) console.log(`  ${t.relname}: rls=${t.relrowsecurity} force=${t.relforcerowsecurity}`)

console.log('\nSemântica confirmada:')
console.log('  - ENABLE RLS: políticas aplicam-se a roles sem BYPASSRLS e não-owner.')
console.log('  - FORCE RLS: estende as políticas ao OWNER da tabela.')
console.log('  - BYPASSRLS (neondb_owner): contorna RLS MESMO com FORCE. FORCE não bloqueia esta role.')
console.log('  - app_role (BYPASSRLS=false): sempre sujeita às políticas, com ou sem FORCE.')
