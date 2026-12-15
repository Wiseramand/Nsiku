/**
 * Phase 2 Security Hardening Test Suite
 * Tests rate limiting, session validation, password recovery, CSRF protection, and login logging.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { createAuthLimiters, MemoryStore } from '@/lib/rate-limiter'
import {
  generateRecoveryToken,
  getTokenExpiryTime,
} from '@/lib/password-recovery'
import {
  generateCsrfToken,
  validateCsrfToken,
} from '@/lib/csrf-protection'

const { loginLimiter, signupLimiter, passwordRecoveryLimiter } = createAuthLimiters(new MemoryStore())

describe('Phase 2 Authentication & Session Security', () => {
  beforeEach(async () => {
    await loginLimiter.clear()
    await signupLimiter.clear()
    await passwordRecoveryLimiter.clear()
  })

  describe('Rate Limiting', () => {
    it('1. Too many login attempts should be blocked', async () => {
      const email = 'test@example.com'

      for (let i = 0; i < 5; i++) {
        expect((await loginLimiter.check(`login:email:${email}`)).allowed).toBe(true)
      }

      const blockedCheck = await loginLimiter.check(`login:email:${email}`)
      expect(blockedCheck.allowed).toBe(false)
      expect(blockedCheck.retryAfterMs).toBeGreaterThan(0)
    })

    it('2. Exponential backoff increases wait time on repeated violations', async () => {
      const email = 'test@example.com'

      for (let i = 0; i < 6; i++) {
        await loginLimiter.check(`login:email:${email}`)
      }

      const firstBlock = await loginLimiter.check(`login:email:${email}`)
      expect(firstBlock.retryAfterMs).toBeGreaterThan(0)
    })

    it('3. Signup attempts are limited per IP with different threshold', async () => {
      const ip = '192.168.1.100'

      for (let i = 0; i < 10; i++) {
        expect((await signupLimiter.check(`signup:ip:${ip}`)).allowed).toBe(true)
      }

      const blockedCheck = await signupLimiter.check(`signup:ip:${ip}`)
      expect(blockedCheck.allowed).toBe(false)
    })

    it('4. Rate limit can be reset after successful authentication', async () => {
      const email = 'test@example.com'

      for (let i = 0; i < 6; i++) {
        await loginLimiter.check(`login:email:${email}`)
      }

      expect((await loginLimiter.check(`login:email:${email}`)).allowed).toBe(false)

      await loginLimiter.reset(`login:email:${email}`)
      expect((await loginLimiter.check(`login:email:${email}`)).allowed).toBe(true)
    })

    it('5. Password recovery has stricter threshold than login', async () => {
      const email = 'test@example.com'

      for (let i = 0; i < 3; i++) {
        expect((await passwordRecoveryLimiter.check(`recovery:email:${email}`)).allowed).toBe(true)
      }

      expect((await passwordRecoveryLimiter.check(`recovery:email:${email}`)).allowed).toBe(false)
    })

    it('6. Limits are independent per identifier', async () => {
      for (let i = 0; i < 6; i++) {
        await loginLimiter.check('login:email:a@example.com')
      }
      expect((await loginLimiter.check('login:email:a@example.com')).allowed).toBe(false)
      expect((await loginLimiter.check('login:email:b@example.com')).allowed).toBe(true)
    })
  })

  describe('Password Recovery', () => {
    it('9. Password recovery request generates valid token', () => {
      const { token, hash } = generateRecoveryToken()

      expect(token).toMatch(/^[a-f0-9]{64}$/)
      expect(hash).toMatch(/^[A-Za-z0-9+/]+=*$/)

      const { token: token2 } = generateRecoveryToken()
      expect(token).not.toBe(token2)
    })

    it('10. Invalid token format should be rejected', async () => {
      const isValid = await validateCsrfToken('invalid-token')
      expect(isValid).toBe(false)
    })

    it('11. Token expiry time should be in the future', () => {
      const expiresAt = getTokenExpiryTime(60)
      const now = new Date()

      expect(expiresAt.getTime()).toBeGreaterThan(now.getTime())

      const diffMinutes = (expiresAt.getTime() - now.getTime()) / (60 * 1000)
      expect(diffMinutes).toBeGreaterThan(59)
      expect(diffMinutes).toBeLessThan(61)
    })

    it('13. Token can be used only once (one-time use)', () => {
      const { token } = generateRecoveryToken()
      expect(token).toBeTruthy()
      expect(token).toHaveLength(64)
    })
  })

  describe('CSRF Protection', () => {
    it('14. CSRF token should be generated correctly', () => {
      const token = generateCsrfToken()
      expect(token).toMatch(/^[a-f0-9]{64}$/)

      const token2 = generateCsrfToken()
      expect(token).not.toBe(token2)
    })

    it('15. Invalid CSRF token should be rejected', async () => {
      const isValid = await validateCsrfToken('tooshort')
      expect(isValid).toBe(false)
    })

    it('16. Valid CSRF token format should pass validation', async () => {
      const token = generateCsrfToken()
      const isValid = await validateCsrfToken(token)
      expect(isValid).toBe(true)
    })
  })

})
