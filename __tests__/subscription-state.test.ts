/**
 * Máquina de estados comercial (lib/subscription-core) — testes puros.
 * Avaliação de 14 dias, tolerância de 7 dias após o fim do período,
 * suspensão e avisos por estado.
 */

import { describe, expect, it } from 'vitest'
import { GRACE_DAYS, TRIAL_DAYS, resolveFirmBilling, type BillingPlan, type SubscriptionRow } from '@/lib/subscription-core'

const NOW = new Date('2026-12-15T12:00:00Z')
const DAY = 24 * 60 * 60 * 1000

const plan: BillingPlan = {
  id: 'profissional',
  name: 'Profissional',
  userLimit: 15,
  storageLimitMb: 20480,
  aiMonthlyLimit: 200,
  includedModules: ['cases', 'clients', 'documents', 'finance', 'calendar', 'tasks', 'portal', 'intelligence'],
}

function daysAgo(days: number) {
  return new Date(NOW.getTime() - days * DAY)
}

function daysAhead(days: number) {
  return new Date(NOW.getTime() + days * DAY)
}

function sub(status: string, currentPeriodEnd: Date | null): SubscriptionRow {
  return { status, planId: plan.id, currentPeriodEnd, plan }
}

describe('resolveFirmBilling', () => {
  it('escritório novo sem subscrição está em avaliação, não suspenso', () => {
    const billing = resolveFirmBilling({ firmCreatedAt: daysAgo(3), subscription: null, fallbackPlan: plan, now: NOW })
    expect(billing.state).toBe('trial')
    expect(billing.suspended).toBe(false)
    expect(billing.daysRemaining).toBe(TRIAL_DAYS - 3)
    expect(billing.notice?.tone).toBe('info')
  })

  it('avaliação terminada sem subscrição suspende o escritório', () => {
    const billing = resolveFirmBilling({ firmCreatedAt: daysAgo(TRIAL_DAYS + 1), subscription: null, fallbackPlan: plan, now: NOW })
    expect(billing.state).toBe('trial')
    expect(billing.suspended).toBe(true)
    expect(billing.notice).toBeNull()
  })

  it('pedido pendente dentro da avaliação continua acessível', () => {
    const billing = resolveFirmBilling({ firmCreatedAt: daysAgo(2), subscription: sub('pending', null), fallbackPlan: plan, now: NOW })
    expect(billing.state).toBe('pending')
    expect(billing.suspended).toBe(false)
    expect(billing.notice?.tone).toBe('info')
  })

  it('pedido pendente após o fim da avaliação suspende o escritório', () => {
    const billing = resolveFirmBilling({ firmCreatedAt: daysAgo(TRIAL_DAYS + 2), subscription: sub('pending', null), fallbackPlan: plan, now: NOW })
    expect(billing.state).toBe('pending')
    expect(billing.suspended).toBe(true)
  })

  it('subscrição activa dentro do período está activa, sem aviso', () => {
    const billing = resolveFirmBilling({ firmCreatedAt: daysAgo(40), subscription: sub('active', daysAhead(10)), fallbackPlan: plan, now: NOW })
    expect(billing.state).toBe('active')
    expect(billing.suspended).toBe(false)
    expect(billing.daysRemaining).toBe(10)
    expect(billing.notice).toBeNull()
  })

  it('subscrição a expirar em 7 dias ou menos gera aviso', () => {
    const billing = resolveFirmBilling({ firmCreatedAt: daysAgo(40), subscription: sub('active', daysAhead(3)), fallbackPlan: plan, now: NOW })
    expect(billing.state).toBe('active')
    expect(billing.notice?.tone).toBe('warning')
  })

  it('período terminado há 2 dias entra em tolerância, não suspenso', () => {
    const billing = resolveFirmBilling({ firmCreatedAt: daysAgo(40), subscription: sub('active', daysAgo(2)), fallbackPlan: plan, now: NOW })
    expect(billing.state).toBe('grace')
    expect(billing.suspended).toBe(false)
    expect(billing.notice?.tone).toBe('danger')
    expect(billing.graceEndsAt?.getTime()).toBe(daysAgo(2).getTime() + GRACE_DAYS * DAY)
  })

  it('período terminado além da tolerância suspende o escritório', () => {
    const billing = resolveFirmBilling({ firmCreatedAt: daysAgo(60), subscription: sub('active', daysAgo(GRACE_DAYS + 1)), fallbackPlan: plan, now: NOW })
    expect(billing.state).toBe('expired')
    expect(billing.suspended).toBe(true)
  })

  it('subscrição marcada como expired pelo cron está suspensa', () => {
    const billing = resolveFirmBilling({ firmCreatedAt: daysAgo(60), subscription: sub('expired', daysAgo(10)), fallbackPlan: plan, now: NOW })
    expect(billing.state).toBe('expired')
    expect(billing.suspended).toBe(true)
  })

  it('subscrição cancelada está suspensa', () => {
    const billing = resolveFirmBilling({ firmCreatedAt: daysAgo(10), subscription: sub('cancelled', daysAhead(10)), fallbackPlan: plan, now: NOW })
    expect(billing.state).toBe('cancelled')
    expect(billing.suspended).toBe(true)
  })

  it('subscrição activa sem data de fim não expira', () => {
    const billing = resolveFirmBilling({ firmCreatedAt: daysAgo(60), subscription: sub('active', null), fallbackPlan: plan, now: NOW })
    expect(billing.state).toBe('active')
    expect(billing.suspended).toBe(false)
    expect(billing.notice).toBeNull()
  })

  it('subscrição em teste com prazo próximo gera aviso', () => {
    const billing = resolveFirmBilling({ firmCreatedAt: daysAgo(2), subscription: sub('trial', daysAhead(5)), fallbackPlan: plan, now: NOW })
    expect(billing.state).toBe('trial')
    expect(billing.suspended).toBe(false)
    expect(billing.notice?.tone).toBe('warning')
  })

  it('módulos vêm do plano efectivo; sem plano usam os módulos núcleo', () => {
    const withPlan = resolveFirmBilling({ firmCreatedAt: daysAgo(1), subscription: sub('active', daysAhead(20)), fallbackPlan: null, now: NOW })
    expect(withPlan.modules).toContain('finance')
    expect(withPlan.modules).toContain('portal')
    const withoutPlan = resolveFirmBilling({ firmCreatedAt: daysAgo(1), subscription: null, fallbackPlan: null, now: NOW })
    expect(withoutPlan.modules).toEqual(['cases', 'clients', 'documents', 'calendar', 'tasks'])
    expect(withoutPlan.modules).not.toContain('finance')
  })
})