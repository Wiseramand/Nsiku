'use client'

import { type FormEvent, useState, useTransition } from 'react'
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
import { iniciarContrato, submeterTransferencia } from '@/app/contratar/[planId]/actions'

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
        {isPending ? 'A gerar referência…' : 'Gerar referência de pagamento'}
        {!isPending && <ArrowRight size={17} aria-hidden="true" />}
      </button>

      <p className="auth-legal">
        Ao continuar aceita os termos de utilização da NSIKU. O acesso é activado após confirmação do pagamento pela equipa NSIKU.
      </p>
    </form>
  )
}

// ─── Step 3 — Pagamento ──────────────────────────────────────────────────────

function Step3Payment({ payment }: { payment: PaymentResult }) {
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

export function ContratarPage({ plan, initialSession }: ContratarPageProps) {
  const [step, setStep] = useState<Step>(1)
  const [payment, setPayment] = useState<PaymentResult | null>(null)

  function headingForStep() {
    if (step === 1) return { title: 'Criar a sua conta', sub: 'Ou inicie sessão se já tiver uma conta NSIKU.' }
    if (step === 2) return { title: 'Confirmar plano', sub: 'Escolha o período e configure o seu espaço.' }
    return { title: 'Efectuar pagamento', sub: 'Transfira o montante e confirme a operação.' }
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
            <Step3Payment payment={payment} />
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
