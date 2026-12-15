export const TRIAL_DAYS = 14
export const GRACE_DAYS = 7
export const CORE_MODULES = ['cases', 'clients', 'documents', 'calendar', 'tasks'] as const

export const MODULE_INFO: Record<string, { label: string; description: string; benefits: string[] }> = {
  finance: {
    label: 'Financeiro',
    description: 'Faturação, pagamentos, despesas e honorários do escritório.',
    benefits: ['Registo de faturas e recibos', 'Controlo de despesas e honorários', 'Relatórios financeiros por processo'],
  },
  portal: {
    label: 'Portal do cliente',
    description: 'Área reservada onde cada cliente acompanha processos, documentos e mensagens.',
    benefits: ['Acesso individual por cliente', 'Partilha segura de documentos', 'Mensagens e pedidos de reunião'],
  },
  intelligence: {
    label: 'NSIKU Intelligence',
    description: 'Análise assistida por IA de documentos e resumos de processos.',
    benefits: ['Revisão e comparação de textos', 'Extração de obrigações e prazos', 'Resumo executivo de processos'],
  },
}

export type BillingPlan = {
  id: string
  name: string
  userLimit: number | null
  storageLimitMb: number | null
  aiMonthlyLimit: number | null
  includedModules: string[]
}

export type BillingState = 'trial' | 'pending' | 'active' | 'grace' | 'expired' | 'cancelled'

export type BillingNotice = { tone: 'info' | 'warning' | 'danger'; text: string; href: string; cta: string }

export type FirmBilling = {
  state: BillingState
  suspended: boolean
  plan: BillingPlan | null
  modules: string[]
  daysRemaining: number | null
  trialEndsAt: Date | null
  graceEndsAt: Date | null
  notice: BillingNotice | null
}

export type SubscriptionRow = {
  status: string
  planId: string
  currentPeriodEnd: Date | null
  plan: BillingPlan | null
}

const DAY_MS = 24 * 60 * 60 * 1000

function daysLeft(target: Date, now: Date) {
  return Math.ceil((target.getTime() - now.getTime()) / DAY_MS)
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(date)
}

/**
 * Máquina de estados comercial pura (sem BD): avaliação de TRIAL_DAYS dias a
 * partir da criação do escritório; subscrição activa até currentPeriodEnd;
 * tolerância de GRACE_DAYS dias após o fim; depois suspenso.
 */
export function resolveFirmBilling(input: {
  firmCreatedAt: Date
  subscription: SubscriptionRow | null
  fallbackPlan: BillingPlan | null
  now?: Date
}): FirmBilling {
  const now = input.now ?? new Date()
  const trialEndsAt = new Date(input.firmCreatedAt.getTime() + TRIAL_DAYS * DAY_MS)
  const sub = input.subscription
  const plan = sub?.plan ?? input.fallbackPlan
  const modules = plan?.includedModules?.length ? plan.includedModules : [...CORE_MODULES]

  let state: BillingState = 'trial'
  let suspended = false
  let daysRemaining: number | null = null
  let graceEndsAt: Date | null = null

  if (sub && (sub.status === 'active' || sub.status === 'trial')) {
    if (sub.currentPeriodEnd) {
      const end = sub.currentPeriodEnd
      if (now.getTime() <= end.getTime()) {
        state = sub.status === 'trial' ? 'trial' : 'active'
        daysRemaining = daysLeft(end, now)
      } else {
        graceEndsAt = new Date(end.getTime() + GRACE_DAYS * DAY_MS)
        if (now.getTime() <= graceEndsAt.getTime()) {
          state = 'grace'
          daysRemaining = daysLeft(graceEndsAt, now)
        } else {
          state = 'expired'
          suspended = true
        }
      }
    } else {
      state = sub.status === 'trial' ? 'trial' : 'active'
    }
  } else if (sub && sub.status === 'pending') {
    state = 'pending'
    daysRemaining = daysLeft(trialEndsAt, now)
    if (now.getTime() > trialEndsAt.getTime()) suspended = true
  } else if (sub && sub.status === 'cancelled') {
    state = 'cancelled'
    suspended = true
  } else if (sub && sub.status === 'expired') {
    state = 'expired'
    suspended = true
  } else {
    state = 'trial'
    daysRemaining = daysLeft(trialEndsAt, now)
    if (now.getTime() > trialEndsAt.getTime()) suspended = true
  }

  let notice: BillingNotice | null = null
  if (!suspended) {
    if (state === 'grace') {
      notice = {
        tone: 'danger',
        text: `A subscrição expirou. Renove até ${formatDate(graceEndsAt!)} para manter o acesso do escritório.`,
        href: '/workspace/billing',
        cta: 'Renovar',
      }
    } else if ((state === 'active' || (state === 'trial' && sub?.status === 'trial')) && daysRemaining !== null && daysRemaining <= 7) {
      notice = {
        tone: 'warning',
        text: daysRemaining === 1 ? 'A subscrição expira amanhã. Renove para evitar a interrupção.' : `A subscrição expira em ${daysRemaining} dias.`,
        href: '/workspace/billing',
        cta: 'Renovar',
      }
    } else if (state === 'pending') {
      notice = {
        tone: 'info',
        text: `Pagamento pendente de confirmação. Período de avaliação: ${Math.max(0, daysRemaining ?? 0)} dia(s) restante(s).`,
        href: '/workspace/billing',
        cta: 'Ver pagamento',
      }
    } else if (state === 'trial' && !sub) {
      notice = {
        tone: 'info',
        text: `Período de avaliação: ${Math.max(0, daysRemaining ?? 0)} dia(s) restante(s). Escolha um plano para continuar depois da avaliação.`,
        href: '/workspace/billing',
        cta: 'Escolher plano',
      }
    }
  }

  return { state, suspended, plan, modules, daysRemaining, trialEndsAt, graceEndsAt, notice }
}