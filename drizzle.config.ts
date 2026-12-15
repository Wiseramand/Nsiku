import 'dotenv/config'
import { defineConfig } from 'drizzle-kit'

// Migrações usam EXCLUSIVAMENTE a credencial administrativa
// (MIGRATION_DATABASE_URL). Nunca cai para DATABASE_URL (runtime app_role).
const url = process.env.MIGRATION_DATABASE_URL
if (!url) {
  throw new Error('[drizzle] MIGRATION_DATABASE_URL não está definida. Migrações exigem a credencial administrativa; DATABASE_URL é reservada ao runtime (app_role).')
}

export default defineConfig({
  schema: './lib/db/schema.ts',
  out: './lib/db/migrations',
  dialect: 'postgresql',
  dbCredentials: { url },
}) satisfies ReturnType<typeof defineConfig>
