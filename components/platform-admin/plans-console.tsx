'use client'

import { savePlan } from '@/app/platform-admin/actions'
import { StatusBadge } from './status-badge'
import { Users, Database, Zap, Plus, Check } from 'lucide-react'
import { useState } from 'react'

const availableModules = [
  ['cases', 'Processos'], ['clients', 'Clientes'], ['documents', 'Documentos'],
  ['finance', 'Financeiro'], ['calendar', 'Agenda'], ['tasks', 'Tarefas'],
  ['portal', 'Portal do cliente'], ['intelligence', 'NSIKU Intelligence'],
] as const

type Plan = {
  id: string; name: string; description: string
  monthlyPriceKz: number | null; annualPriceKz: number | null
  userLimit: number | null; storageLimitMb: number | null; aiMonthlyLimit: number | null
  includedModules: unknown; isActive: boolean
}

function formatKz(v: number) {
  return new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(v) + ' Kz'
}

export function PlansConsole({ plans }: { plans: Plan[] }) {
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
          Novo plano
        </button>
      </div>

      {showNew && (
        <div className="rounded p-6" style={{ background: '#fffefa', border: '1px solid var(--nsiku-border)' }}>
          <span className="eyebrow mb-4 block"><span className="eyebrow-line" />NOVO PLANO</span>
          <PlanForm plan={null} />
        </div>
      )}

      {plans.length === 0 ? (
        <div className="rounded py-16 text-center" style={{ border: '1px dashed var(--nsiku-border)' }}>
          <p style={{ fontSize: 13, color: '#85837d' }}>Nenhum plano criado ainda.</p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {plans.map((plan) => <PlanCard key={plan.id} plan={plan} />)}
        </div>
      )}
    </div>
  )
}

function PlanCard({ plan }: { plan: Plan }) {
  const [editing, setEditing] = useState(false)
  const modules = Array.isArray(plan.includedModules) ? plan.includedModules as string[] : []

  return (
    <div className="rounded overflow-hidden" style={{ background: '#fffefa', border: '1px solid var(--nsiku-border)' }}>
      <div className="p-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <code style={{ fontSize: 9, background: 'var(--nsiku-ivory)', color: '#85837d', padding: '2px 7px', borderRadius: 3 }}>{plan.id}</code>
              <StatusBadge status={plan.isActive ? 'active' : 'suspended'} labels={{ active: 'Disponível', suspended: 'Indisponível' }} />
            </div>
            <h3 style={{ fontFamily: 'Georgia, serif', fontSize: 20, fontWeight: 400, color: 'var(--nsiku-ink)', margin: 0 }}>{plan.name}</h3>
            <p style={{ fontSize: 11, color: '#85837d', marginTop: 4 }}>{plan.description || '—'}</p>
          </div>
        </div>

        {/* Prices */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="rounded p-3" style={{ background: 'var(--nsiku-ivory)', border: '1px solid var(--nsiku-border)' }}>
            <p style={{ fontSize: 8, fontWeight: 600, letterSpacing: '0.12em', color: '#85837d', textTransform: 'uppercase' }}>Mensal</p>
            <p style={{ fontFamily: 'Georgia, serif', fontSize: 17, color: '#987944', marginTop: 4 }}>
              {plan.monthlyPriceKz ? formatKz(plan.monthlyPriceKz) : 'Sob consulta'}
            </p>
          </div>
          <div className="rounded p-3" style={{ background: 'var(--nsiku-ivory)', border: '1px solid var(--nsiku-border)' }}>
            <p style={{ fontSize: 8, fontWeight: 600, letterSpacing: '0.12em', color: '#85837d', textTransform: 'uppercase' }}>Anual</p>
            <p style={{ fontFamily: 'Georgia, serif', fontSize: 17, color: '#5f765e', marginTop: 4 }}>
              {plan.annualPriceKz ? formatKz(plan.annualPriceKz) : '—'}
            </p>
          </div>
        </div>

        {/* Limits */}
        <div className="space-y-2 mb-4">
          {[
            { icon: Users,    label: 'Utilizadores', value: plan.userLimit ? String(plan.userLimit) : '∞' },
            { icon: Database, label: 'Armazenamento', value: plan.storageLimitMb ? `${(plan.storageLimitMb / 1024).toFixed(0)} GB` : '∞' },
            { icon: Zap,      label: 'IA / mês',      value: plan.aiMonthlyLimit ? String(plan.aiMonthlyLimit) : '∞' },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center justify-between" style={{ fontSize: 11 }}>
              <span className="flex items-center gap-2" style={{ color: '#85837d' }}><Icon className="h-3.5 w-3.5" />{label}</span>
              <span style={{ fontWeight: 600, color: 'var(--nsiku-ink)' }}>{value}</span>
            </div>
          ))}
        </div>

        {/* Modules */}
        {modules.length > 0 && (
          <div>
            <p style={{ fontSize: 8, fontWeight: 600, letterSpacing: '0.12em', color: '#85837d', textTransform: 'uppercase', marginBottom: 8 }}>Módulos</p>
            <div className="flex flex-wrap gap-1.5">
              {modules.map((m) => {
                const label = availableModules.find(([id]) => id === m)?.[1]
                return (
                  <span key={m} className="rounded-full px-2 py-0.5" style={{ background: 'rgba(200,169,106,0.1)', color: '#987944', fontSize: 9, border: '1px solid rgba(200,169,106,0.2)' }}>
                    {label || m}
                  </span>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Edit toggle */}
      <div className="px-5 pb-5" style={{ borderTop: '1px solid var(--nsiku-border)' }}>
        <button
          onClick={() => setEditing(v => !v)}
          style={{ marginTop: 16, width: '100%', minHeight: 36, border: '1px solid var(--nsiku-border)', borderRadius: 4, background: 'var(--nsiku-ivory)', color: '#7e7b73', fontSize: 9, fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase', cursor: 'pointer' }}
        >
          {editing ? 'Fechar edição' : 'Editar plano'}
        </button>
        {editing && <div className="mt-5"><PlanForm plan={plan} /></div>}
      </div>
    </div>
  )
}

function PlanForm({ plan }: { plan: Plan | null }) {
  const modules = Array.isArray(plan?.includedModules) ? plan.includedModules as string[] : []

  return (
    <form action={savePlan} className="auth-form">
      {plan && <input type="hidden" name="id" value={plan.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {!plan && (
          <label className="field-label">Identificador
            <div className="input-wrap"><input name="id" required maxLength={48} pattern="[a-z0-9][a-z0-9-]{1,47}" placeholder="ex: plano-basico" /></div>
          </label>
        )}
        <label className="field-label">Nome
          <div className="input-wrap"><input name="name" required minLength={2} maxLength={80} defaultValue={plan?.name ?? ''} placeholder="ex: Plano Básico" /></div>
        </label>
        <label className="field-label">Preço Mensal (Kz)
          <div className="input-wrap"><input name="monthlyPriceKz" type="number" min="0" step="1" defaultValue={plan?.monthlyPriceKz ?? ''} placeholder="0" /></div>
        </label>
        <label className="field-label">Preço Anual (Kz)
          <div className="input-wrap"><input name="annualPriceKz" type="number" min="0" step="1" defaultValue={plan?.annualPriceKz ?? ''} placeholder="0" /></div>
        </label>
        <label className="field-label">Limite de utilizadores
          <div className="input-wrap"><input name="userLimit" type="number" min="0" defaultValue={plan?.userLimit ?? ''} placeholder="Ilimitado" /></div>
        </label>
        <label className="field-label">Armazenamento (MB)
          <div className="input-wrap"><input name="storageLimitMb" type="number" min="0" defaultValue={plan?.storageLimitMb ?? ''} placeholder="Ilimitado" /></div>
        </label>
        <label className="field-label">Uso mensal de IA
          <div className="input-wrap"><input name="aiMonthlyLimit" type="number" min="0" defaultValue={plan?.aiMonthlyLimit ?? ''} placeholder="Ilimitado" /></div>
        </label>
        <label className="flex items-center gap-3 sm:col-span-2 cursor-pointer" style={{ fontSize: 11, color: '#393831', fontWeight: 600 }}>
          <input type="checkbox" name="isActive" defaultChecked={plan?.isActive ?? true} className="h-4 w-4" />
          Plano disponível para contratação
        </label>
      </div>
      <label className="field-label">Descrição
        <div className="input-wrap" style={{ alignItems: 'flex-start', paddingTop: 10, paddingBottom: 10 }}>
          <textarea name="description" rows={2} defaultValue={plan?.description ?? ''} maxLength={500} placeholder="Descreva o plano..." style={{ width: '100%', border: 0, outline: 0, background: 'transparent', color: 'var(--nsiku-ink)', fontSize: 12, resize: 'none' }} />
        </div>
      </label>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="field-label mb-2">Módulos incluídos</legend>
        <div className="grid grid-cols-2 gap-2">
          {availableModules.map(([value, label]) => (
            <label key={value} className="flex items-center gap-2 rounded px-3 py-2 cursor-pointer" style={{ border: '1px solid var(--nsiku-border)', background: 'var(--nsiku-ivory)', fontSize: 11, color: '#393831' }}>
              <input type="checkbox" name="includedModules" value={value} defaultChecked={modules.includes(value)} className="h-3.5 w-3.5" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <button type="submit" className="button-primary auth-submit">{plan ? 'Guardar alterações' : 'Criar plano'}</button>
    </form>
  )
}
