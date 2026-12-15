'use client'

import { type FormEvent, useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Check,
  CheckCircle,
  Copy,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  TriangleAlert,
  UserRound,
} from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { BrandMark } from '@/components/brand-mark'
import { criarPagamentoPayPay, consultarPagamentoPayPay, iniciarContrato, submeterTransferencia } from '@/app/contratar/[planId]/actions'

// ─── Types ───────────────────────────────────────────────────────────────────

export type Plan = {
  id: string
  name: string
  description: string
  monthlyPriceKz: number | null
  annualPriceKz: number | null
  userLimit: number | null
  features: string[]
}

export type ContratarPageProps = {
  plan: Plan
  initialSession: { name: string; email: string } | null
  payPayEnabled: boolean
}

type Step = 1 | 2 | 3

type PaymentResult = {
  reference: string
  transactionId: string
  amountKz: number
  firmId: string
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatKz(value: number): string {
  return value.toLocaleString('pt-AO') + ' Kz'
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

// ─── Step indicator ──────────────────────────────────────────────────────────

function StepIndicator({ current }: { current: Step }) {
  const steps = [
    { n: 1 as Step, label: 'Conta' },
    { n: 2 as Step, label: 'Plano' },
    { n: 3 as Step, label: 'Pagamento' },
  ]
  return (
    <div className="contratar-steps">
      {steps.map(({ n, label }, i) => (
        <div key={n} className="contratar-step-item">
          <div className={`contratar-step-bubble${current === n ? ' contratar-step-bubble--active' : ''}${current > n ? ' contratar-step-bubble--done' : ''}`}>
            {current > n ? <Check size={12} aria-hidden="true" /> : n}
          </div>
          <span className={`contratar-step-label${current === n ? ' contratar-step-label--active' : ''}`}>{label}</span>
          {i < steps.length - 1 && <span className="contratar-step-connector" aria-hidden="true" />}
        </div>
      ))}
    </div>
  )
}

// ─── Step 1 — Conta ──────────────────────────────────────────────────────────

function Step1Auth({
  initialSession,
  onDone,
}: {
  initialSession: { name: string; email: string } | null
  onDone: () => void
}) {
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-up')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')

  if (initialSession) {
    return (
      <div className="contratar-auth-existing">
        <div className="contratar-auth-existing-info">
          <span className="contratar-auth-existing-label">SESSÃO ACTIVA</span>
          <strong>{initialSession.name}</strong>
          <span>{initialSession.email}</span>
        </div>
        <button className="button-primary contratar-full-btn" type="button" onClick={onDone}>
          Continuar com esta conta <ArrowRight size={16} aria-hidden="true" />
        </button>
        <p className="auth-switch">
          Não é a conta certa?{' '}
          <a
            href="/api/auth/sign-out"
            onClick={async (e) => {
              e.preventDefault()
              await authClient.signOut()
              window.location.reload()
            }}
          >
            Sair e usar outra conta
          </a>
        </p>
      </div>
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setIsSubmitting(true)
    const fd = new FormData(event.currentTarget)
    const email = String(fd.get('email') ?? '').trim().toLowerCase()
    const password = String(fd.get('password') ?? '')

    try {
      const result =
        mode === 'sign-up'
          ? await authClient.signUp.email({
              name: String(fd.get('name') ?? '').trim(),
              email,
              password,
            })
          : await authClient.signIn.email({ email, password })

      if (result.error) {
        setMessage('Não foi possível validar os dados. Verifique-os e tente novamente.')
        return
      }
      onDone()
    } catch {
      setMessage('O serviço está temporariamente indisponível. Tente novamente.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <>
      <form className="auth-form" onSubmit={handleSubmit}>
        {mode === 'sign-up' && (
          <label className="field-label" htmlFor="ct-name">
            Nome completo
            <span className="input-wrap">
              <UserRound size={17} aria-hidden="true" />
              <input id="ct-name" name="name" type="text" autoComplete="name" placeholder="Ex.: Ana Manuel" required minLength={2} maxLength={120} />
            </span>
          </label>
        )}
        <label className="field-label" htmlFor="ct-email">
          E-mail profissional
          <span className="input-wrap">
            <Mail size={17} aria-hidden="true" />
            <input id="ct-email" name="email" type="email" autoComplete="email" placeholder="nome@escritorio.ao" required maxLength={254} />
          </span>
        </label>
        <label className="field-label" htmlFor="ct-password">
          Palavra-passe
          <span className="input-wrap">
            <LockKeyhole size={17} aria-hidden="true" />
            <input
              id="ct-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
              placeholder={mode === 'sign-up' ? 'Mínimo de 8 caracteres' : 'Introduza a sua palavra-passe'}
              required
              minLength={8}
              maxLength={128}
            />
            <button
              className="password-toggle"
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </span>
        </label>
        {message && <p className="form-message" role="alert">{message}</p>}
        <button className="button-primary auth-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'A processar…' : mode === 'sign-up' ? 'Criar conta e continuar' : 'Entrar e continuar'}
          {!isSubmitting && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>
      <p className="auth-switch">
        {mode === 'sign-up' ? 'Já tem uma conta?' : 'Ainda não tem conta?'}{' '}
        <button
          type="button"
          className="contratar-mode-toggle"
          onClick={() => { setMode(mode === 'sign-up' ? 'sign-in' : 'sign-up'); setMessage('') }}
        >
          {mode === 'sign-up' ? 'Iniciar sessão' : 'Criar conta'}
        </button>
      </p>
    </>
  )
}

// ─── Step 2 — Plano ──────────────────────────────────────────────────────────

function Step2Plan({
  plan,
  onDone,
}: {
  plan: Plan
  onDone: (result: PaymentResult) => void
}) {
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'annual'>('monthly')
  const [firmName, setFirmName] = useState('')
  const [firmSlug, setFirmSlug] = useState('')
  const [slugEdited, setSlugEdited] = useState(false)
  const [promoCode, setPromoCode] = useState('')
  const [message, setMessage] = useState('')
  const [isPending, startTransition] = useTransition()

  function handleFirmNameChange(value: string) {
    setFirmName(value)
    if (!slugEdited) setFirmSlug(slugify(value))
  }

  function handleSlugChange(value: string) {
    setSlugEdited(true)
    setFirmSlug(value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')

    const fd = new FormData()
    fd.set('planId', plan.id)
    fd.set('billingInterval', billingInterval)
    fd.set('firmName', firmName)
    fd.set('firmSlug', firmSlug)
    fd.set('promotionCode', promoCode)

    startTransition(async () => {
      const result = await iniciarContrato(fd)
      if (!result.ok) {
        setMessage(result.error)
        return
      }
      onDone(result)
    })
  }

  const price = billingInterval === 'annual' ? plan.annualPriceKz : plan.monthlyPriceKz
  const monthlyEquiv = plan.annualPriceKz ? Math.round(plan.annualPriceKz / 12) : null

  return (
    <form className="auth-form" onSubmit={handleSubmit} style={{ gap: '20px' }}>
      {/* Plan summary */}
      <div className="contratar-plan-card">
        <div className="contratar-plan-card-top">
          <div>
            <span className="contratar-plan-badge">{plan.id.toUpperCase()}</span>
            <strong className="contratar-plan-name">{plan.name}</strong>
          </div>
          {plan.userLimit && (
            <span className="contratar-plan-users">até {plan.userLimit} utilizadores</span>
          )}
        </div>
        {plan.description && (
          <p className="contratar-plan-desc">{plan.description}</p>
        )}
        <ul className="contratar-plan-features">
          {plan.features.map((f) => (
            <li key={f}>
              <Check size={12} aria-hidden="true" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Billing period */}
      <fieldset className="contratar-fieldset">
        <legend className="contratar-fieldset-legend">Período de faturação</legend>
        <div className="contratar-billing-options">
          <label className={`contratar-billing-option${billingInterval === 'monthly' ? ' contratar-billing-option--active' : ''}`}>
            <input
              type="radio"
              name="billingInterval"
              value="monthly"
              checked={billingInterval === 'monthly'}
              onChange={() => setBillingInterval('monthly')}
            />
            <div>
              <strong>Mensal</strong>
              {plan.monthlyPriceKz ? (
                <span>{formatKz(plan.monthlyPriceKz)}/mês</span>
              ) : (
                <span>Sob consulta</span>
              )}
            </div>
          </label>
          {plan.annualPriceKz && (
            <label className={`contratar-billing-option${billingInterval === 'annual' ? ' contratar-billing-option--active' : ''}`}>
              <input
                type="radio"
                name="billingInterval"
                value="annual"
                checked={billingInterval === 'annual'}
                onChange={() => setBillingInterval('annual')}
              />
              <div>
                <div className="contratar-billing-label-row">
                  <strong>Anual</strong>
                  <span className="contratar-billing-badge">POUPA ~16%</span>
                </div>
                <span>{formatKz(plan.annualPriceKz)}/ano</span>
                {monthlyEquiv && <small>≈ {formatKz(monthlyEquiv)}/mês</small>}
              </div>
            </label>
          )}
        </div>
      </fieldset>

      {/* Firm name + slug */}
      <label className="field-label" htmlFor="ct-firmName">
        Nome do escritório
        <span className="input-wrap">
          <input
            id="ct-firmName"
            name="firmName"
            type="text"
            placeholder="Ex.: Ferreira &amp; Associados"
            required
            minLength={2}
            maxLength={120}
            value={firmName}
            onChange={(e) => handleFirmNameChange(e.target.value)}
          />
        </span>
      </label>

      <label className="field-label" htmlFor="ct-firmSlug">
        Identificador único
        <span className="input-wrap slug-wrap">
          <span className="slug-prefix">nsiku.ao/</span>
          <input
            id="ct-firmSlug"
            name="firmSlug"
            type="text"
            placeholder="ex-ferreira-associados"
            required
            minLength={3}
            maxLength={48}
            value={firmSlug}
            onChange={(e) => handleSlugChange(e.target.value)}
          />
        </span>
        <span className="contratar-field-hint">Apenas letras minúsculas, números e hífen. Não pode ser alterado depois.</span>
      </label>

      {/* Promo code */}
      <label className="field-label" htmlFor="ct-promo">
        Código promocional <span style={{ fontWeight: 400, color: '#aaa', fontSize: '9px' }}>(opcional)</span>
        <span className="input-wrap">
          <input
            id="ct-promo"
            name="promotionCode"
            type="text"
            placeholder="NSIKU-XXXX"
            maxLength={32}
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
          />
        </span>
      </label>

      {/* Price summary */}
      {price && (
        <div className="contratar-price-summary">
          <span>Total a pagar agora</span>
          <strong>{formatKz(price)}</strong>
        </div>
      )}

      {message && <p className="form-message" role="alert">{message}</p>}

      <button className="button-primary contratar-full-btn" type="submit" disabled={isPending}>
        {isPending ? 'A preparar pagamento…' : 'Continuar para pagamento'}
        {!isPending && <ArrowRight size={17} aria-hidden="true" />}
      </button>

      <p className="auth-legal">
        Ao continuar aceita os termos de utilização da NSIKU. O acesso é activado após confirmação do pagamento.
      </p>
    </form>
  )
}

// ─── Step 3 — Pagamento ──────────────────────────────────────────────────────

type PayPayMethod = 'multicaixa_express' | 'multicaixa_reference'

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="contratar-ref-row" style={{ justifyContent: 'space-between' }}>
      <div>
        <span className="contratar-ref-label">{label}</span>
        <code className="contratar-ref-code">{value}</code>
      </div>
      <button
        type="button"
        className="contratar-copy-btn"
        aria-label={`Copiar ${label.toLowerCase()}`}
        onClick={() => {
          navigator.clipboard.writeText(value).then(() => {
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
          })
        }}
      >
        {copied ? <Check size={15} /> : <Copy size={15} />}
        {copied ? 'Copiado' : 'Copiar'}
      </button>
    </div>
  )
}

function Step3Payment({ payment, payPayEnabled }: { payment: PaymentResult; payPayEnabled: boolean }) {
  type Screen = 'choose' | 'express-form' | 'waiting' | 'manual' | 'confirmed' | 'closed'
  const [screen, setScreen] = useState<Screen>(payPayEnabled ? 'choose' : 'manual')
  const [waitingMethod, setWaitingMethod] = useState<PayPayMethod>('multicaixa_express')
  const [payData, setPayData] = useState<{ entityId?: string; referenceId?: string; phone?: string }>({})
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [isPending, startTransition] = useTransition()
  const [isChecking, setIsChecking] = useState(false)

  async function checkPayment(): Promise<'pending' | 'confirmed' | 'closed' | 'error'> {
    const fd = new FormData()
    fd.set('transactionId', payment.transactionId)
    const result = await consultarPagamentoPayPay(fd)
    if (!result.ok) return 'error'
    return result.status
  }

  useEffect(() => {
    if (screen !== 'waiting') return
    let attempts = 0
    const timer = setInterval(async () => {
      attempts += 1
      const status = await checkPayment()
      if (status === 'confirmed') setScreen('confirmed')
      else if (status === 'closed') setScreen('closed')
      else if (attempts >= 150) clearInterval(timer)
    }, 8000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, payment.transactionId])

  function startPayPay(method: 'express' | 'reference', phoneNumber?: string) {
    setMessage('')
    const fd = new FormData()
    fd.set('transactionId', payment.transactionId)
    fd.set('method', method)
    if (phoneNumber) fd.set('phone', phoneNumber)

    startTransition(async () => {
      const result = await criarPagamentoPayPay(fd)
      if (!result.ok) {
        setMessage(result.error)
        return
      }
      setWaitingMethod(result.method)
      setPayData({ entityId: result.entityId, referenceId: result.referenceId, phone: phoneNumber })
      setScreen('waiting')
    })
  }

  async function manualCheck() {
    setIsChecking(true)
    setMessage('')
    const status = await checkPayment()
    setIsChecking(false)
    if (status === 'confirmed') setScreen('confirmed')
    else if (status === 'closed') setScreen('closed')
    else if (status === 'error') setMessage('Não foi possível verificar agora. Tente novamente dentro de momentos.')
    else setMessage('Pagamento ainda não detectado. Se já pagou, aguarde alguns instantes.')
  }

  if (screen === 'confirmed') {
    return (
      <div className="contratar-success">
        <div className="contratar-success-icon">
          <CheckCircle size={32} aria-hidden="true" />
        </div>
        <h3>Pagamento confirmado</h3>
        <p>A sua subscrição está activa. O espaço de trabalho do escritório já está disponível.</p>
        <div className="contratar-success-ref">
          <span>Referência</span>
          <strong>{payment.reference}</strong>
        </div>
        <Link className="button-primary contratar-full-btn" href="/workspace" style={{ marginTop: '8px', textDecoration: 'none', display: 'flex', justifyContent: 'center' }}>
          Entrar no espaço de trabalho <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    )
  }

  if (screen === 'closed') {
    return (
      <div className="contratar-success">
        <div className="contratar-success-icon">
          <TriangleAlert size={32} aria-hidden="true" />
        </div>
        <h3>Pedido de pagamento fechado</h3>
        <p>O pagamento não foi concluído a tempo e o pedido foi fechado. Pode iniciar um novo pagamento ou usar a transferência bancária.</p>
        {message && <p className="form-message" role="alert">{message}</p>}
        <button className="button-primary contratar-full-btn" type="button" onClick={() => { setMessage(''); setScreen('choose') }}>
          Tentar novamente <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    )
  }

  if (screen === 'waiting') {
    return (
      <>
        {waitingMethod === 'multicaixa_express' ? (
          <div className="contratar-bank-box">
            <span className="contratar-bank-title">MULTICAIXA EXPRESS</span>
            <p style={{ margin: '8px 0', fontSize: '13px', lineHeight: 1.6 }}>
              Enviámos um pedido de pagamento de <strong>{formatKz(payment.amountKz)}</strong> para o número{' '}
              <strong>{payData.phone}</strong>. Abra a notificação no seu telemóvel e aprove o pagamento no Multicaixa Express.
            </p>
          </div>
        ) : (
          <div className="contratar-bank-box">
            <span className="contratar-bank-title">PAGAMENTO POR REFERÊNCIA</span>
            <p style={{ margin: '8px 0', fontSize: '13px', lineHeight: 1.6 }}>
              Pague em qualquer aplicação Multicaixa, Multicaixa Express ou ATM, usando os dados abaixo:
            </p>
            <dl className="contratar-bank-details">
              <div>
                <dt>Entidade</dt>
                <dd style={{ fontFamily: 'monospace' }}>{payData.entityId}</dd>
              </div>
              <div>
                <dt>Referência</dt>
                <dd style={{ fontFamily: 'monospace' }}>{payData.referenceId}</dd>
              </div>
              <div>
                <dt>Montante</dt>
                <dd>{formatKz(payment.amountKz)}</dd>
              </div>
            </dl>
            {payData.entityId && <CopyField label="ENTIDADE" value={payData.entityId} />}
            {payData.referenceId && <CopyField label="REFERÊNCIA" value={payData.referenceId} />}
          </div>
        )}

        <div className="contratar-warning">
          <TriangleAlert size={15} aria-hidden="true" />
          <p>A confirmação é automática: assim que o pagamento for concluído, esta página avança sozinha. Não feche a janela.</p>
        </div>

        {message && <p className="form-message" role="alert">{message}</p>}

        <button className="button-primary contratar-full-btn" type="button" onClick={manualCheck} disabled={isChecking}>
          {isChecking ? 'A verificar…' : 'Já paguei — verificar agora'}
          {!isChecking && <ArrowRight size={17} aria-hidden="true" />}
        </button>
        <button className="contratar-mode-toggle" type="button" onClick={() => { setMessage(''); setScreen('choose') }}>
          Escolher outro método de pagamento
        </button>
      </>
    )
  }

  if (screen === 'choose') {
    return (
      <>
        <div className="contratar-price-summary">
          <span>Total a pagar</span>
          <strong>{formatKz(payment.amountKz)}</strong>
        </div>
        <fieldset className="contratar-fieldset">
          <legend className="contratar-fieldset-legend">Método de pagamento</legend>
          <div className="contratar-billing-options" style={{ gridTemplateColumns: '1fr' }}>
            <button className="contratar-billing-option" type="button" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => { setMessage(''); setScreen('express-form') }}>
              <div>
                <strong>Multicaixa Express</strong>
                <span>Aprova o pagamento no seu telemóvel, em segundos</span>
              </div>
            </button>
            <button className="contratar-billing-option" type="button" style={{ textAlign: 'left', cursor: 'pointer' }} disabled={isPending} onClick={() => startPayPay('reference')}>
              <div>
                <strong>Referência Multicaixa</strong>
                <span>{isPending ? 'A gerar referência…' : 'Pague com entidade e referência em qualquer app ou ATM'}</span>
              </div>
            </button>
            <button className="contratar-billing-option" type="button" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => { setMessage(''); setScreen('manual') }}>
              <div>
                <strong>Transferência bancária</strong>
                <span>Transferência manual com confirmação pela equipa NSIKU</span>
              </div>
            </button>
          </div>
        </fieldset>
        {message && <p className="form-message" role="alert">{message}</p>}
      </>
    )
  }

  if (screen === 'express-form') {
    return (
      <form
        className="auth-form"
        style={{ gap: '16px' }}
        onSubmit={(e) => {
          e.preventDefault()
          startPayPay('express', phone.replace(/\s+/g, ''))
        }}
      >
        <div className="contratar-price-summary">
          <span>Total a pagar</span>
          <strong>{formatKz(payment.amountKz)}</strong>
        </div>
        <label className="field-label" htmlFor="ct-mcx-phone">
          Número associado ao Multicaixa Express
          <span className="input-wrap">
            <input
              id="ct-mcx-phone"
              name="phone"
              type="tel"
              inputMode="numeric"
              placeholder="9XX XXX XXX"
              required
              pattern="9[0-9]{8}"
              maxLength={9}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 9))}
            />
          </span>
          <span className="contratar-field-hint">9 dígitos, começa por 9. Vai receber um pedido de aprovação no telemóvel.</span>
        </label>
        {message && <p className="form-message" role="alert">{message}</p>}
        <button className="button-primary contratar-full-btn" type="submit" disabled={isPending || !/^9\d{8}$/.test(phone)}>
          {isPending ? 'A enviar pedido…' : 'Enviar pedido de pagamento'}
          {!isPending && <ArrowRight size={17} aria-hidden="true" />}
        </button>
        <button className="contratar-mode-toggle" type="button" onClick={() => { setMessage(''); setScreen('choose') }}>
          Voltar aos métodos de pagamento
        </button>
      </form>
    )
  }

  return <ManualTransferPayment payment={payment} />
}

function ManualTransferPayment({ payment }: { payment: PaymentResult }) {
  const [copied, setCopied] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [payerNote, setPayerNote] = useState('')
  const [transferMade, setTransferMade] = useState(false)
  const [message, setMessage] = useState('')
  const [isPending, startTransition] = useTransition()

  function copyReference() {
    navigator.clipboard.writeText(payment.reference).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')

    const fd = new FormData()
    fd.set('transactionId', payment.transactionId)
    fd.set('payerNote', payerNote)
    if (transferMade) fd.set('transferMade', 'on')

    startTransition(async () => {
      const result = await submeterTransferencia(fd)
      if (!result.ok) {
        setMessage(result.error)
        return
      }
      setSubmitted(true)
    })
  }

  if (submitted) {
    return (
      <div className="contratar-success">
        <div className="contratar-success-icon">
          <CheckCircle size={32} aria-hidden="true" />
        </div>
        <h3>Transferência submetida</h3>
        <p>A equipa NSIKU irá verificar o pagamento e activar o acesso ao espaço de trabalho. Receberá uma notificação quando o acesso estiver disponível.</p>
        <div className="contratar-success-ref">
          <span>Referência</span>
          <strong>{payment.reference}</strong>
        </div>
        <Link className="button-primary contratar-full-btn" href="/sign-in" style={{ marginTop: '8px', textDecoration: 'none', display: 'flex', justifyContent: 'center' }}>
          Ir para o início de sessão <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    )
  }

  return (
    <>
      {/* Reference display */}
      <div className="contratar-ref-box">
        <span className="contratar-ref-label">REFERÊNCIA DE PAGAMENTO</span>
        <div className="contratar-ref-row">
          <code className="contratar-ref-code">{payment.reference}</code>
          <button
            type="button"
            className="contratar-copy-btn"
            onClick={copyReference}
            aria-label="Copiar referência"
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </div>
        <span className="contratar-ref-amount">{formatKz(payment.amountKz)}</span>
      </div>

      {/* Bank transfer instructions */}
      <div className="contratar-bank-box">
        <span className="contratar-bank-title">INSTRUÇÕES DE TRANSFERÊNCIA</span>
        <dl className="contratar-bank-details">
          <div>
            <dt>Banco</dt>
            <dd>A confirmar com a equipa NSIKU</dd>
          </div>
          <div>
            <dt>Titular</dt>
            <dd>NSIKU — Tecnologia Jurídica</dd>
          </div>
          <div>
            <dt>Referência</dt>
            <dd style={{ fontFamily: 'monospace' }}>{payment.reference}</dd>
          </div>
          <div>
            <dt>Montante</dt>
            <dd>{formatKz(payment.amountKz)}</dd>
          </div>
        </dl>
      </div>

      {/* Warning */}
      <div className="contratar-warning">
        <TriangleAlert size={15} aria-hidden="true" />
        <p>Os dados bancários definitivos devem ser confirmados com a equipa NSIKU antes de efectuar qualquer transferência. Esta informação é apenas indicativa.</p>
      </div>

      {/* Submission form */}
      <form className="auth-form" onSubmit={handleSubmit} style={{ gap: '16px' }}>
        <label className="field-label" htmlFor="ct-payerNote">
          Referência ou nota da transferência
          <textarea
            id="ct-payerNote"
            name="payerNote"
            className="contratar-textarea"
            placeholder="Ex.: Transferência efectuada pelo Banco X, ref. 20260610-NSK…"
            required
            minLength={3}
            maxLength={300}
            rows={3}
            value={payerNote}
            onChange={(e) => setPayerNote(e.target.value)}
          />
        </label>

        <label className="contratar-checkbox-label">
          <input
            type="checkbox"
            name="transferMade"
            checked={transferMade}
            onChange={(e) => setTransferMade(e.target.checked)}
            required
          />
          <span>Confirmo que já efectuei a transferência bancária com a referência indicada.</span>
        </label>

        {message && <p className="form-message" role="alert">{message}</p>}

        <button
          className="button-primary contratar-full-btn"
          type="submit"
          disabled={isPending || !transferMade}
        >
          {isPending ? 'A submeter…' : 'Confirmar transferência'}
          {!isPending && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>
    </>
  )
}

// ─── Main page component ─────────────────────────────────────────────────────

export function ContratarPage({ plan, initialSession, payPayEnabled }: ContratarPageProps) {
  const [step, setStep] = useState<Step>(1)
  const [payment, setPayment] = useState<PaymentResult | null>(null)

  function headingForStep() {
    if (step === 1) return { title: 'Criar a sua conta', sub: 'Ou inicie sessão se já tiver uma conta NSIKU.' }
    if (step === 2) return { title: 'Confirmar plano', sub: 'Escolha o período e configure o seu espaço.' }
    return { title: 'Efectuar pagamento', sub: 'Escolha o método e conclua a subscrição.' }
  }

  const { title, sub } = headingForStep()

  return (
    <main className="auth-layout">
      {/* Left story panel */}
      <section className="auth-story contratar-story" aria-label="Subscrição NSIKU">
        <div className="auth-story-top"><BrandMark /></div>
        <div className="story-copy">
          <span className="eyebrow"><span className="eyebrow-line" /> PLANO {plan.name.toUpperCase()}</span>
          <h1>O seu escritório.<br /><span>Em ordem, desde o primeiro dia.</span></h1>
          <p>Configure o espaço de trabalho, convide a equipa e comece a gerir processos, documentos e clientes numa plataforma integrada.</p>
          <div className="contratar-story-plan">
            <span className="contratar-story-plan-name">{plan.name}</span>
            {plan.monthlyPriceKz && (
              <span className="contratar-story-plan-price">{formatKz(plan.monthlyPriceKz)}<small>/mês</small></span>
            )}
            {plan.userLimit && (
              <span className="contratar-story-plan-users">até {plan.userLimit} utilizadores</span>
            )}
          </div>
        </div>
        <div className="story-footer">
          <span>ANGOLA · NSIKU 2026</span>
          <span>ACESSO ACTIVADO APÓS PAGAMENTO</span>
        </div>
      </section>

      {/* Right panel */}
      <section className="auth-panel">
        <div className="auth-panel-brand"><BrandMark compact /></div>
        <div className="auth-card contratar-card">
          <StepIndicator current={step} />
          <div className="auth-heading">
            <span className="eyebrow">PASSO {step} DE 3</span>
            <h2>{title}</h2>
            <p>{sub}</p>
          </div>

          {step === 1 && (
            <Step1Auth
              initialSession={initialSession}
              onDone={() => setStep(2)}
            />
          )}

          {step === 2 && (
            <Step2Plan
              plan={plan}
              onDone={(result) => {
                setPayment(result)
                setStep(3)
              }}
            />
          )}

          {step === 3 && payment && (
            <Step3Payment payment={payment} payPayEnabled={payPayEnabled} />
          )}
        </div>
        <footer className="auth-panel-footer">
          <span>© {new Date().getFullYear()} NSIKU</span>
          <Link href="/" className="contratar-back-link">← Voltar ao início</Link>
        </footer>
      </section>
    </main>
  )
}
