import { neonConfig, Pool } from '@neondatabase/serverless'
import ws from 'ws'
import { drizzle } from 'drizzle-orm/neon-serverless'
import * as schema from './schema'

neonConfig.webSocketConstructor = ws

// ---------------------------------------------------------------------------
// Runtime database role guard
//
// The NSIKU runtime MUST connect with the restricted application role
// (`app_role`). Connecting with an administrative role (e.g. Neon's
// `neondb_owner`, which carries BYPASSRLS) would silently disable every Row
// Level Security policy implemented for multitenant isolation.
// ---------------------------------------------------------------------------

const ADMIN_ROLE_MARKERS = ['neondb_owner', 'postgres', 'cloud_admin', 'neon_superuser']

function assertRuntimeUrl(url: string | undefined): string {
  if (!url) {
    throw new Error(
      '[db] DATABASE_URL não está definida. Configure a connection string da role de aplicação (app_role) antes de arrancar o NSIKU.',
    )
  }
  const decoded = decodeURIComponent(url)
  const usesAdminRole = ADMIN_ROLE_MARKERS.some((marker) => decoded.includes(`://${marker}:`) || decoded.includes(`:${marker}@`))
  if (usesAdminRole) {
    throw new Error(
      '[db] DATABASE_URL aponta para uma role administrativa (por exemplo neondb_owner), que tem BYPASSRLS e contorna o RLS multitenant. ' +
      'Configure DATABASE_URL com a role restrita app_role. Migrações devem usar MIGRATION_DATABASE_URL.',
    )
  }
  return url
}

const runtimeUrl = assertRuntimeUrl(process.env.DATABASE_URL)

export async function ensureRuntimeDatabaseRole(): Promise<{ current_user: string; session_user: string }> {
  const identity = await pool.query('SELECT current_user AS current_user, session_user AS session_user')
  const row = identity.rows[0] as { current_user: string; session_user: string } | undefined
  const privileges = await pool.query(
    'SELECT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS rolsuper, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS rolbypassrls',
  )
  const perms = privileges.rows[0] as { rolsuper: boolean; rolbypassrls: boolean } | undefined
  if (!row || !perms) {
    throw new Error('[db] Não foi possível verificar a identidade da role de base de dados do runtime.')
  }
  if (perms.rolsuper || perms.rolbypassrls) {
    throw new Error(
      `[db] A role de runtime (${row.current_user}) tem privilégios administrativos (superuser ou BYPASSRLS). O NSIKU recusa arrancar: use app_role.`,
    )
  }
  if (row.current_user !== 'app_role') {
    throw new Error(
      `[db] A role de runtime é "${row.current_user}" em vez de "app_role". Corrija DATABASE_URL antes de arrancar a aplicação.`,
    )
  }
  return row
}

function failClosed(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error)
  console.error(`[db] FAIL-CLOSED: ${message}`)
  try { void pool.end() } catch { /* já encerrada */ }
  process.exit(1)
}

const globalForDatabase = globalThis as typeof globalThis & { nsikuPool?: Pool }

export const pool =
  globalForDatabase.nsikuPool ??
  new Pool({
    connectionString: runtimeUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  })

if (process.env.NODE_ENV !== 'production') globalForDatabase.nsikuPool = pool

export const db = drizzle(pool, { schema })

// Verificação fail-closed no arranque do processo: mata o servidor com erro
// explícito caso a ligação runtime não seja a role restrita app_role.
void ensureRuntimeDatabaseRole().catch(failClosed)
