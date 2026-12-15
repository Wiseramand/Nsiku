/**
 * Flow-policy regression suite — runs against a REAL database as app_role.
 *
 * Guards the policies restored by migration 0018 (lost in the RLS unification)
 * and the client-portal invite policies added by migration 0019:
 *  1. Invitation read by token: pending + unexpired invitation is visible with
 *     only app.invitation_token set; wrong/expired tokens see nothing.
 *  2. Client portal self-read: a user sees ONLY their own active portal access
 *     with only app.user_id set (no tenant context).
 *  3. Platform admin membership read: app.platform_admin='on' exposes counts;
 *     without it, memberships stay fail-closed.
 *  4. Portal invite read by token + client preview; expired/wrong tokens blind.
 *  5. Portal access insert via invite: accept flag + valid token + own user.
 *
 * All writes run inside transactions that are rolled back — no data persists.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { config as loadEnv } from 'dotenv'
import { neonConfig, Pool } from '@neondatabase/serverless'
import ws from 'ws'

loadEnv({ path: '.env.local' })
neonConfig.webSocketConstructor = ws

const url = process.env.DATABASE_URL
const hasDb = Boolean(url && url.includes('app_role'))

describe.skipIf(!hasDb)('RLS flow policies (live database)', () => {
  let pool: Pool
  let firmA = ''

  beforeAll(async () => {
    pool = new Pool({ connectionString: url, max: 2, connectionTimeoutMillis: 15_000 })
    const firms = await pool.query('SELECT id FROM law_firms ORDER BY created_at LIMIT 1')
    firmA = firms.rows[0]?.id
  }, 30_000)

  afterAll(async () => {
    await pool?.end().catch(() => {})
  })

  it('1. invitation is readable by its token only, while pending and unexpired', async () => {
    expect(firmA).toBeTruthy()
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [firmA])
      const ins = await client.query(`
        INSERT INTO law_firm_invitations (tenant_id, email, token, invited_by, role, expires_at)
        VALUES ($1, 'rls-flow-test@exemplo.ao', gen_random_uuid(), 'rls-test', 'associate_lawyer', now() + interval '1 day')
        RETURNING token
      `, [firmA])
      const token = ins.rows[0].token
      await client.query(`
        INSERT INTO law_firm_invitations (tenant_id, email, token, invited_by, role, expires_at)
        VALUES ($1, 'rls-flow-expired@exemplo.ao', gen_random_uuid(), 'rls-test', 'associate_lawyer', now() - interval '1 day')
        RETURNING token
      `, [firmA]).then(async (r) => {
        // Leitura sem tenant, apenas com o token — como faz /convite/[token].
        await client.query(`SELECT set_config('app.tenant_id', '', true)`)
        await client.query(`SELECT set_config('app.invitation_token', $1, true)`, [token])
        const ok = await client.query('SELECT email FROM law_firm_invitations')
        expect(ok.rows.map((x: { email: string }) => x.email)).toEqual(['rls-flow-test@exemplo.ao'])

        await client.query(`SELECT set_config('app.invitation_token', $1, true)`, [r.rows[0].token])
        const expired = await client.query('SELECT email FROM law_firm_invitations')
        expect(expired.rows.length).toBe(0)

        await client.query(`SELECT set_config('app.invitation_token', gen_random_uuid()::text, true)`)
        const wrong = await client.query('SELECT email FROM law_firm_invitations')
        expect(wrong.rows.length).toBe(0)
      })
      await client.query('ROLLBACK')
    } finally {
      client.release()
    }
  }, 30_000)

  it('2. portal access is self-readable without tenant context, and only for its owner', async () => {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [firmA])
      const c = await client.query(`
        INSERT INTO law_firm_clients (tenant_id, full_name, created_by)
        VALUES ($1, 'RLS Flow Client', 'rls-test') RETURNING id
      `, [firmA])
      await client.query(`
        INSERT INTO law_firm_client_portal_access (tenant_id, client_id, user_id, created_by)
        VALUES ($1, $2, 'rls-flow-owner', 'rls-test')
      `, [firmA, c.rows[0].id])

      await client.query(`SELECT set_config('app.tenant_id', '', true)`)
      await client.query(`SELECT set_config('app.user_id', 'rls-flow-owner', true)`)
      const own = await client.query('SELECT user_id FROM law_firm_client_portal_access')
      expect(own.rows.length).toBe(1)

      await client.query(`SELECT set_config('app.user_id', 'rls-flow-stranger', true)`)
      const other = await client.query('SELECT user_id FROM law_firm_client_portal_access')
      expect(other.rows.length).toBe(0)
      await client.query('ROLLBACK')
    } finally {
      client.release()
    }
  }, 30_000)

  it('3. platform admin sees membership counts; plain context stays fail-closed', async () => {
    const client = await pool.connect()
    try {
      const closed = await client.query('SELECT count(*)::int AS n FROM law_firm_memberships')
      expect(closed.rows[0].n).toBe(0)

      await client.query('BEGIN')
      await client.query(`SELECT set_config('app.platform_admin', 'on', true)`)
      const open = await client.query('SELECT count(*)::int AS n FROM law_firm_memberships')
      expect(open.rows[0].n).toBeGreaterThan(0)
      await client.query('ROLLBACK')
    } finally {
      client.release()
    }
  }, 30_000)

  it('4. portal invite and client preview are readable by token only, while pending and unexpired', async () => {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [firmA])
      const c = await client.query(`
        INSERT INTO law_firm_clients (tenant_id, full_name, email, created_by)
        VALUES ($1, 'RLS Portal Invite Client', 'rls-portal-invite@exemplo.ao', 'rls-test') RETURNING id
      `, [firmA])
      const pending = await client.query(`
        INSERT INTO law_firm_client_portal_invites (tenant_id, client_id, token, created_by, expires_at)
        VALUES ($1, $2, gen_random_uuid()::text, 'rls-test', now() + interval '1 day') RETURNING token
      `, [firmA, c.rows[0].id])
      const expired = await client.query(`
        INSERT INTO law_firm_client_portal_invites (tenant_id, client_id, token, created_by, expires_at)
        VALUES ($1, $2, gen_random_uuid()::text, 'rls-test', now() - interval '1 day') RETURNING token
      `, [firmA, c.rows[0].id])

      await client.query(`SELECT set_config('app.tenant_id', '', true)`)
      await client.query(`SELECT set_config('app.portal_invite_token', $1, true)`, [pending.rows[0].token])
      const ok = await client.query('SELECT client_id FROM law_firm_client_portal_invites')
      expect(ok.rows.length).toBe(1)
      const preview = await client.query('SELECT full_name FROM law_firm_clients')
      expect(preview.rows.map((x: { full_name: string }) => x.full_name)).toEqual(['RLS Portal Invite Client'])

      await client.query(`SELECT set_config('app.portal_invite_token', $1, true)`, [expired.rows[0].token])
      expect((await client.query('SELECT id FROM law_firm_client_portal_invites')).rows.length).toBe(0)
      expect((await client.query('SELECT id FROM law_firm_clients')).rows.length).toBe(0)

      await client.query(`SELECT set_config('app.portal_invite_token', gen_random_uuid()::text, true)`)
      expect((await client.query('SELECT id FROM law_firm_client_portal_invites')).rows.length).toBe(0)
      expect((await client.query('SELECT id FROM law_firm_clients')).rows.length).toBe(0)
      await client.query('ROLLBACK')
    } finally {
      client.release()
    }
  }, 30_000)

  it('5. portal access insert via invite requires the accept flag, a valid token and the own user', async () => {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [firmA])
      const c = await client.query(`
        INSERT INTO law_firm_clients (tenant_id, full_name, email, created_by)
        VALUES ($1, 'RLS Portal Accept Client', 'rls-portal-accept@exemplo.ao', 'rls-test') RETURNING id
      `, [firmA])
      const invite = await client.query(`
        INSERT INTO law_firm_client_portal_invites (tenant_id, client_id, token, created_by, expires_at)
        VALUES ($1, $2, gen_random_uuid()::text, 'rls-test', now() + interval '1 day') RETURNING id, token
      `, [firmA, c.rows[0].id])
      const { id: inviteId, token } = invite.rows[0]

      await client.query(`SELECT set_config('app.tenant_id', '', true)`)
      await client.query(`SELECT set_config('app.user_id', 'rls-portal-owner', true)`)
      await client.query(`SELECT set_config('app.portal_invite_token', $1, true)`, [token])

      const insertAccess = `
        INSERT INTO law_firm_client_portal_access (tenant_id, client_id, user_id, created_by)
        VALUES ($1, $2, 'rls-portal-owner', 'rls-portal-owner')
      `
      // Sem a flag de aceitação: fail-closed.
      await client.query('SAVEPOINT no_flag')
      await expect(client.query(insertAccess, [firmA, c.rows[0].id])).rejects.toThrow()
      await client.query('ROLLBACK TO SAVEPOINT no_flag')

      // Token errado: fail-closed mesmo com a flag.
      await client.query(`SELECT set_config('app.accept_portal_invite', 'on', true)`)
      await client.query(`SELECT set_config('app.portal_invite_token', gen_random_uuid()::text, true)`)
      await client.query('SAVEPOINT wrong_token')
      await expect(client.query(insertAccess, [firmA, c.rows[0].id])).rejects.toThrow()
      await client.query('ROLLBACK TO SAVEPOINT wrong_token')

      // Token válido + flag + próprio utilizador: permitido.
      await client.query(`SELECT set_config('app.portal_invite_token', $1, true)`, [token])
      await client.query(insertAccess, [firmA, c.rows[0].id])
      const own = await client.query('SELECT user_id FROM law_firm_client_portal_access')
      expect(own.rows.length).toBe(1)

      // Marcar o convite como aceite pelo próprio utilizador.
      await client.query(`
        UPDATE law_firm_client_portal_invites
        SET status = 'accepted', accepted_by = 'rls-portal-owner', accepted_at = now()
        WHERE id = $1
      `, [inviteId])
      await client.query(`SELECT set_config('app.portal_invite_token', '', true)`)
      expect((await client.query('SELECT id FROM law_firm_client_portal_invites')).rows.length).toBe(0)
      await client.query('ROLLBACK')
    } finally {
      client.release()
    }
  }, 30_000)

  it('6. intern promotion updates the membership role and notifies under tenant context only', async () => {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [firmA])
      await client.query(`SELECT set_config('app.manage_members', 'on', true)`)
      await client.query(`
        INSERT INTO law_firm_memberships (tenant_id, user_id, role)
        VALUES ($1, 'rls-intern-user', 'trainee_lawyer')
      `, [firmA])
      await client.query(`
        INSERT INTO law_firm_member_profiles
          (tenant_id, user_id, patrono_user_id, internship_started_at, internship_duration_months, internship_evaluation_status)
        VALUES ($1, 'rls-intern-user', 'rls-patrono-user', (now() - interval '7 months')::date, 6, 'approved')
      `, [firmA])

      // Promoção: apenas contexto de tenant (sem manage_members), como faz a rotina.
      await client.query(`SELECT set_config('app.manage_members', '', true)`)
      const upd = await client.query(`
        UPDATE law_firm_memberships SET role = 'associate_lawyer'
        WHERE tenant_id = $1 AND user_id = 'rls-intern-user'
        RETURNING role
      `, [firmA])
      expect(upd.rows[0].role).toBe('associate_lawyer')

      await client.query(`
        INSERT INTO law_firm_notifications (tenant_id, user_id, notification_type, title)
        VALUES ($1, 'rls-intern-user', 'internship.promoted', 'Estágio concluído')
      `, [firmA])
      const note = await client.query(`SELECT title FROM law_firm_notifications WHERE user_id = 'rls-intern-user'`)
      expect(note.rows.length).toBe(1)

      // Sem tenant: a leitura do perfil fica fail-closed.
      await client.query(`SELECT set_config('app.tenant_id', '', true)`)
      const blind = await client.query(`SELECT user_id FROM law_firm_member_profiles WHERE user_id = 'rls-intern-user'`)
      expect(blind.rows.length).toBe(0)
      await client.query('ROLLBACK')
    } finally {
      client.release()
    }
  }, 30_000)
})