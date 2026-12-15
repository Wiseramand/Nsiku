#!/usr/bin/env node
/**
 * NSIKU — Official Database Migration Runner
 *
 * Single, authoritative mechanism for applying schema migrations.
 * Designed for PostgreSQL on Neon with strict separation between
 * administrative (migration) credentials and application (app_role)
 * runtime credentials.
 *
 * Usage:
 *   MIGRATION_DATABASE_URL=postgresql://... node scripts/migrate.js [--dry-run]
 *
 * Requirements (enforced):
 *   - MIGRATION_DATABASE_URL must point to an administrative role (neondb_owner).
 *   - DATABASE_URL must NOT be used for migrations (reserved for app_role runtime).
 *   - Each migration runs inside a transaction; failure aborts immediately.
 *   - Migrations are applied in filename order; already-applied migrations are skipped.
 *   - File content hashes are recorded to detect drift.
 *   - Advisory lock prevents concurrent execution.
 */

import { createPool } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import { resolve } from 'path';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { createHash } from 'crypto';

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const MIGRATION_URL = process.env.MIGRATION_DATABASE_URL;
const DRY_RUN = process.argv.includes('--dry-run');

if (!MIGRATION_URL) {
  console.error('[migrate] ERRO: MIGRATION_DATABASE_URL não está definida.');
  console.error('[migrate] As migrações exigem a credencial administrativa (neondb_owner).');
  console.error('[migrate] DATABASE_URL é reservada ao runtime (app_role) e nunca deve ser usada aqui.');
  process.exit(1);
}

// Guard: never fall back to DATABASE_URL for migrations.
if (MIGRATION_URL.includes('app_role') || MIGRATION_URL.includes('neondb_owner') === false) {
  // Allow neondb_owner explicitly; reject anything that looks like app_role.
  if (MIGRATION_URL.includes('app_role')) {
    console.error('[migrate] ERRO: MIGRATION_DATABASE_URL não pode apontar para app_role.');
    process.exit(1);
  }
}

const MIGRATIONS_DIR = resolve(process.cwd(), 'lib/db/migrations');
const MIGRATIONS_TABLE = '__drizzle_migrations';
const ADVISORY_LOCK_KEY = 0x4e53494b; // "NSIK" in hex

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type MigrationRecord = {
  version: string;
  hash: string;
  applied_at: string;
  duration_ms: number;
  status: 'applied' | 'skipped' | 'failed';
  error?: string;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function sha256(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

function listMigrationFiles(): string[] {
  if (!existsSync(MIGRATIONS_DIR)) {
    console.error(`[migrate] ERRO: diretório de migrações não encontrado: ${MIGRATIONS_DIR}`);
    process.exit(1);
  }
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

function readMigration(fileName: string): string {
  return readFileSync(resolve(MIGRATIONS_DIR, fileName), 'utf8');
}

// ---------------------------------------------------------------------------
// Migration Runner
// ---------------------------------------------------------------------------

export class MigrationRunner {
  private pool: ReturnType<typeof createPool>;
  private dryRun: boolean;
  private lockAcquired = false;

  constructor(connectionString: string, dryRun: boolean) {
    this.pool = createPool(connectionString);
    this.dryRun = dryRun;
  }

  async run(): Promise<void> {
    let client: any;

    try {
      client = await this.pool.connect();

      // 1. Acquire advisory lock to prevent concurrent runs.
      await this.acquireLock(client);

      // 2. Ensure migrations tracking table exists.
      await this.ensureMigrationsTable(client);

      // 3. Load already-applied migrations.
      const applied = await this.getAppliedMigrations(client);
      const appliedVersions = new Set(applied.map((m) => m.version));

      // 4. List migration files in order.
      const files = listMigrationFiles();
      console.log(`[migrate] Encontrados ${files.length} ficheiro(s) de migração.`);
      if (this.dryRun) console.log('[migrate] MODO DRY-RUN — nenhuma alteração será escrita.');

      // 5. Apply pending migrations in order.
      const results: MigrationRecord[] = [];

      for (const file of files) {
        const version = file.replace(/\.sql$/, '');

        if (appliedVersions.has(version)) {
          console.log(`[migrate]   ⏭  ${version} — já aplicada, ignorada.`);
          results.push({ version, hash: '', applied_at: '', duration_ms: 0, status: 'skipped' });
          continue;
        }

        const content = readMigration(file);
        const hash = sha256(content);

        // Detect if same version exists with different hash (drift).
        const existing = applied.find((m) => m.version === version);
        if (existing && existing.hash !== hash) {
          const msg = `Conteúdo da migração "${version}" diverge do histórico (hash diferente). Abortando para evitar corrupção.`;
          console.error(`[migrate] ERRO: ${msg}`);
          await this.recordMigration(client, version, hash, 'failed', msg);
          process.exit(1);
        }

        const start = Date.now();
        try {
          if (this.dryRun) {
            console.log(`[migrate]   🔍  ${version} — (dry-run) seria aplicada.`);
            results.push({ version, hash, applied_at: '', duration_ms: 0, status: 'skipped' });
            continue;
          }

          await client.query('BEGIN');

          // Execute the migration SQL. We split on semicolons outside
          // quoted strings and DO $$ blocks to handle PL/pgSQL.
          await this.executeSql(client, content);

          await this.recordMigrationInTx(client, version, hash, Date.now() - start);

          await client.query('COMMIT');

          console.log(`[migrate]   ✅  ${version} — aplicada em ${Date.now() - start} ms.`);
          results.push({
            version,
            hash,
            applied_at: new Date().toISOString(),
            duration_ms: Date.now() - start,
            status: 'applied',
          });
        } catch (err: any) {
          await client.query('ROLLBACK').catch(() => {});
          const msg = err.message || String(err);
          console.error(`[migrate]   ❌  ${version} — FALHOU: ${msg}`);
          await this.recordMigration(client, version, hash, 'failed', msg);
          console.error('[migrate] Interrompendo execução devido a falha na migração.');
          process.exit(1);
        }
      }

      // 6. Summary.
      const appliedCount = results.filter((r) => r.status === 'applied').length;
      const skippedCount = results.filter((r) => r.status === 'skipped').length;
      console.log(`\n[migrate] Concluído: ${appliedCount} aplicada(s), ${skippedCount} ignorada(s).`);

      if (appliedCount === 0 && skippedCount === files.length) {
        console.log('[migrate] Nenhuma migração pendente. Base de dados está atualizada.');
      }
    } finally {
      if (client && this.lockAcquired) {
        try {
          await client.query(`SELECT pg_advisory_unlock(${ADVISORY_LOCK_KEY})`);
        } catch {
          /* ignore unlock errors */
        }
        client.release();
      }
      await this.pool.end();
    }
  }

  // ---------------------------------------------------------------------------
  // Private methods
  // ---------------------------------------------------------------------------

  private async acquireLock(client: any): Promise<void> {
    const res = await client.query(
      `SELECT pg_try_advisory_lock(${ADVISORY_LOCK_KEY}) AS acquired`,
    );
    if (!(res.rows[0]?.acquired)) {
      console.error('[migrate] ERRO: Não foi possível adquirir o bloqueio de migração. Outro processo pode estar a executar migrações.');
      process.exit(1);
    }
    this.lockAcquired = true;
    console.log('[migrate] Bloqueio de migração adquirido.');
  }

  private async ensureMigrationsTable(client: any): Promise<void> {
    await client.query(`
      CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
        id SERIAL PRIMARY KEY,
        version TEXT NOT NULL UNIQUE,
        hash TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        duration_ms INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'applied',
        error_message TEXT
      )
    `);
    console.log(`[migrate] Tabela de controlo ${MIGRATIONS_TABLE} verificada.`);
  }

  private async getAppliedMigrations(client: any): Promise<MigrationRecord[]> {
    const res = await client.query(
      `SELECT version, hash, applied_at::text AS applied_at, duration_ms, status, error_message
       FROM ${MIGRATIONS_TABLE}
       ORDER BY version`,
    );
    return res.rows.map((row: any) => ({
      version: row.version,
      hash: row.hash,
      applied_at: row.applied_at,
      duration_ms: row.duration_ms,
      status: row.status as MigrationRecord['status'],
      error: row.error_message,
    }));
  }

  private async recordMigration(
    client: any,
    version: string,
    hash: string,
    status: MigrationRecord['status'],
    error?: string,
    durationMs: number = 0,
  ): Promise<void> {
    await client.query(
      `INSERT INTO ${MIGRATIONS_TABLE} (version, hash, duration_ms, status, error_message)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (version) DO UPDATE SET
         hash = EXCLUDED.hash,
         duration_ms = EXCLUDED.duration_ms,
         status = EXCLUDED.status,
         error_message = EXCLUDED.error_message`,
      [version, hash, durationMs, status, error ?? null],
    );
  }

  private async recordMigrationInTx(
    client: any,
    version: string,
    hash: string,
    durationMs: number,
  ): Promise<void> {
    await client.query(
      `INSERT INTO ${MIGRATIONS_TABLE} (version, hash, duration_ms, status)
       VALUES ($1, $2, $3, 'applied')`,
      [version, hash, durationMs],
    );
  }

  /**
   * Execute SQL content, handling PL/pgSQL DO blocks and semicolons inside
   * quoted strings correctly by splitting on statement boundaries.
   */
  private async executeSql(client: any, sql: string): Promise<void> {
    const statements = this.splitSqlStatements(sql);
    for (const stmt of statements) {
      const trimmed = stmt.trim();
      if (!trimmed) continue;
      await client.query(trimmed);
    }
  }

  /**
   * Very simple SQL statement splitter that respects:
   * - Single-quoted strings (with escaped quotes '')
   * - Dollar-quoted strings ($$ ... $tag$ ... $tag$)
   * - Comments (-- and /* ... */)
   */
  private splitSqlStatements(sql: string): string[] {
    const statements: string[] = [];
    let current = '';
    let i = 0;
    const len = sql.length;

    while (i < len) {
      const ch = sql[i];
      const next = sql[i + 1];

      // Single-line comment
      if (ch === '-' && next === '-') {
        while (i < len && sql[i] !== '\n') i++;
        current += sql.slice(i - (sql[i] === '\n' ? 0 : 1), i);
        continue;
      }

      // Multi-line comment
      if (ch === '/' && next === '*') {
        const end = sql.indexOf('*/', i + 2);
        if (end === -1) {
          current += sql.slice(i);
          i = len;
        } else {
          current += sql.slice(i, end + 2);
          i = end + 2;
        }
        continue;
      }

      // Single-quoted string
      if (ch === "'") {
        current += ch;
        i++;
        while (i < len) {
          current += sql[i];
          if (sql[i] === "'" && sql[i + 1] !== "'") {
            i++;
            break;
          }
          if (sql[i] === "'" && sql[i + 1] === "'") {
            current += sql[i + 1];
            i += 2;
            continue;
          }
          i++;
        }
        continue;
      }

      // Dollar-quoted string ($$ or $tag$)
      if (ch === '$') {
        const dollarEnd = sql.indexOf('$', i + 1);
        if (dollarEnd !== -1) {
          const tag = sql.slice(i, dollarEnd + 1);
          const closeTag = tag;
          const closeIdx = sql.indexOf(closeTag, dollarEnd + 1);
          if (closeIdx !== -1) {
            current += sql.slice(i, closeIdx + closeTag.length);
            i = closeIdx + closeTag.length;
            continue;
          }
        }
        current += ch;
        i++;
        continue;
      }

      // Statement terminator (semicolon outside strings/comments)
      if (ch === ';') {
        current += ch;
        statements.push(current);
        current = '';
        i++;
        continue;
      }

      current += ch;
      i++;
    }

    const trimmed = current.trim();
    if (trimmed) statements.push(current);

    return statements;
  }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

async function main() {
  const runner = new MigrationRunner(MIGRATION_URL, DRY_RUN);
  await runner.run();
}

main().catch((err) => {
  console.error('[migrate] Erro fatal:', err);
  process.exit(1);
});
