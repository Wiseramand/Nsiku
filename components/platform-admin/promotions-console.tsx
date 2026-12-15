'use client'

import { savePromotion, updatePromotionStatus } from '@/app/platform-admin/actions'
import { StatusBadge } from './status-badge'
import { Check, Plus } from 'lucide-react'
import { useState } from 'react'

type Promotion = {
  id: string; code: string; name: string; description: string
  discountPercent: number; discountMonths: number; maxFirms: number | null
  benefits: unknown; status: string
  startsAt: Date | null; endsAt: Date | null; usedCount: number
}

export function PromotionsConsole({ promotions }: { promotions: Promotion[] }) {
  const [showNew, setShowNew] = useState(false)

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          onClick={() => setShowNew(v => !v)}
          className="button-primary"
          style={{ minHeight: 40, padding: '0 18px', display: 'inline-flex', alignItems: 'center', gap: 8 }}
        >
          <Plus className="h-4 w-4" />
          Nova promoção
        </button>
      </div>

      {showNew && (
        <div className="rounded p-6" style={{ background: '#fffefa', border: '1px solid var(--nsiku-border)' }}>
          <span className="eyebrow mb-4 block"><span className="eyebrow-line" />NOVA PROMOÇÃO</span>
          <PromotionForm />
        </div>
      )}

      {promotions.length === 0 ? (
        <div className="rounded py-16 text-center" style={{ border: '1px dashed var(--nsiku-border)' }}>
          <p style={{ fontSize: 13, color: '#85837d' }}>Nenhuma promoção criada ainda.</p>
          <p style={{ fontSize: 11, color: '#85837d', marginTop: 4 }}>A primeira oferta ficará em rascunho até ser aprovada.</p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {promotions.map((p) => <PromotionCard key={p.id} promotion={p} />)}
        </div>
      )}
    </div>
  )
}

function PromotionCard({ promotion }: { promotion: Promotion }) {
  const benefits = Array.isArray(promotion.benefits) ? promotion.benefits as string[] : []
  const pct = promotion.maxFirms ? Math.round((promotion.usedCount / promotion.maxFirms) * 100) : null

  return (
    <div className="rounded overflow-hidden" style={{ background: '#fffefa', border: '1px solid var(--nsiku-border)' }}>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <StatusBadge status={promotion.status} />
              <code style={{ fontSize: 10, background: 'rgba(200,169,106,0.1)', color: '#987944', padding: '2px 7px', borderRadius: 3, border: '1px solid rgba(200,169,106,0.2)' }}>
                {promotion.code}
              </code>
            </div>
            <h3 style={{ fontFamily: 'Georgia, serif', fontSize: 18, fontWeight: 400, color: 'var(--nsiku-ink)', margin: 0 }}>{promotion.name}</h3>
            <p style={{ fontSize: 11, color: '#85837d', marginTop: 4 }}>{promotion.description || '—'}</p>
          </div>
          <div className="text-right shrink-0">
            <p style={{ fontFamily: 'Georgia, serif', fontSize: 26, color: '#987944', fontWeight: 400, lineHeight: 1 }}>{promotion.discountPercent}%</p>
            <p style={{ fontSize: 9, color: '#85837d', marginTop: 4 }}>{promotion.discountMonths} meses</p>
          </div>
        </div>

        {promotion.maxFirms && (
          <div className="mt-4">
            <div className="flex justify-between mb-1" style={{ fontSize: 9, color: '#85837d' }}>
              <span>Utilização</span>
              <span>{promotion.usedCount} / {promotion.maxFirms}</span>
            </div>
            <div className="h-1 w-full rounded-full" style={{ background: 'var(--nsiku-border)' }}>
              <div className="h-1 rounded-full transition-all" style={{ width: `${Math.min(pct ?? 0, 100)}%`, background: pct && pct >= 80 ? '#9a3f36' : '#c8a96a' }} />
            </div>
          </div>
        )}

        {benefits.length > 0 && (
          <ul className="mt-4 space-y-1.5">
            {benefits.slice(0, 4).map((b, i) => (
              <li key={i} className="flex items-start gap-2" style={{ fontSize: 11, color: '#7e7b73' }}>
                <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: '#5f765e' }} />
                {b}
              </li>
            ))}
          </ul>
        )}
      </div>

      {promotion.status !== 'expired' && (
        <div className="px-5 pb-5" style={{ borderTop: '1px solid var(--nsiku-border)' }}>
          <form action={updatePromotionStatus} className="mt-4">
            <input type="hidden" name="promotionId" value={promotion.id} />
            <button
              type="submit" name="status"
              value={promotion.status === 'active' ? 'suspended' : 'active'}
              style={{
                width: '100%', minHeight: 36, borderRadius: 4, fontSize: 9, fontWeight: 600,
                letterSpacing: '0.12em', textTransform: 'uppercase' as const, cursor: 'pointer',
                ...(promotion.status === 'active'
                  ? { background: 'var(--nsiku-ivory)', color: '#7e7b73', border: '1px solid var(--nsiku-border)' }
                  : { background: 'var(--nsiku-ink)', color: '#faf8f2', border: '1px solid var(--nsiku-ink)' }),
              }}
            >
              {promotion.status === 'active' ? 'Suspender oferta' : 'Aprovar e ativar'}
            </button>
          </form>
        </div>
      )}
    </div>
  )
}

function PromotionForm() {
  return (
    <form action={savePromotion} className="auth-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="field-label">Nome
          <div className="input-wrap"><input name="name" defaultValue="Parceiros Fundadores" required maxLength={100} /></div>
        </label>
        <label className="field-label">Código
          <div className="input-wrap"><input name="code" defaultValue="FUNDADORES10" required maxLength={32} pattern="[A-Za-z0-9-]{2,32}" style={{ fontFamily: 'monospace' }} /></div>
        </label>
        <label className="field-label">Desconto (%)
          <div className="input-wrap"><input name="discountPercent" type="number" min="0" max="100" defaultValue="40" required /></div>
        </label>
        <label className="field-label">Duração (meses)
          <div className="input-wrap"><input name="discountMonths" type="number" min="1" max="120" defaultValue="12" required /></div>
        </label>
        <label className="field-label">Limite de escritórios
          <div className="input-wrap"><input name="maxFirms" type="number" min="1" defaultValue="10" /></div>
        </label>
        <label className="field-label">Início
          <div className="input-wrap"><input name="startsAt" type="datetime-local" /></div>
        </label>
        <label className="field-label sm:col-span-2">Fim
          <div className="input-wrap"><input name="endsAt" type="datetime-local" /></div>
        </label>
      </div>
      <label className="field-label">Descrição
        <div className="input-wrap" style={{ alignItems: 'flex-start', paddingTop: 10, paddingBottom: 10 }}>
          <textarea name="description" rows={2} maxLength={500} defaultValue="Condições especiais para os primeiros escritórios parceiros da NSIKU." style={{ width: '100%', border: 0, outline: 0, background: 'transparent', color: 'var(--nsiku-ink)', fontSize: 12, resize: 'none' }} />
        </div>
      </label>
      <label className="field-label">Benefícios <span style={{ fontWeight: 400, color: '#85837d' }}>(um por linha)</span>
        <div className="input-wrap" style={{ alignItems: 'flex-start', paddingTop: 10, paddingBottom: 10 }}>
          <textarea name="benefits" rows={4} maxLength={1200} defaultValue={"Onboarding assistido\nFormação inicial da equipa\nSuporte prioritário\nCondições especiais de renovação"} style={{ width: '100%', border: 0, outline: 0, background: 'transparent', color: 'var(--nsiku-ink)', fontSize: 12, fontFamily: 'monospace', resize: 'none' }} />
        </div>
      </label>
      <button type="submit" className="button-primary auth-submit">Guardar como rascunho</button>
    </form>
  )
}
