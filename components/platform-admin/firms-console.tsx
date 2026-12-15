'use client'

import { StatusBadge } from './status-badge'
import { Building2, Users } from 'lucide-react'

type Firm = {
  id: string; name: string; slug: string; status: string
  email: string | null; createdAt: Date
  planName: string | null; subscriptionStatus: string | null
  memberCount: number; daysRemaining: number | null
}

export function FirmsConsole({ firms }: { firms: Firm[] }) {
  if (firms.length === 0) {
    return (
      <div className="rounded py-16 text-center" style={{ border: '1px dashed var(--nsiku-border)' }}>
        <Building2 className="mx-auto mb-4" style={{ width: 32, height: 32, color: '#d8d4c8' }} />
        <p style={{ fontSize: 13, color: '#85837d' }}>Nenhum escritório registado ainda.</p>
      </div>
    )
  }

  return (
    <div className="rounded overflow-hidden" style={{ background: '#fffefa', border: '1px solid var(--nsiku-border)' }}>
      <div className="overflow-x-auto">
        <table className="w-full" style={{ fontSize: 12 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--nsiku-border)' }}>
              {['Escritório', 'Plano', 'Dias Restantes', 'Membros', 'Estado', 'Subscrição', 'Registado'].map(col => (
                <th key={col} className="px-5 py-3 text-left" style={{ fontSize: 8, fontWeight: 600, letterSpacing: '0.14em', color: '#85837d', textTransform: 'uppercase' }}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {firms.map(f => (
              <tr key={f.id} style={{ borderBottom: '1px solid #f0ece3' }}>
                <td className="px-5 py-3.5">
                  <p style={{ fontWeight: 600, color: 'var(--nsiku-ink)' }}>{f.name}</p>
                  <p style={{ fontSize: 10, color: '#85837d', marginTop: 2 }}>{f.email ?? f.slug}</p>
                </td>
                <td className="px-5 py-3.5" style={{ color: '#85837d' }}>{f.planName ?? '—'}</td>
                <td className="px-5 py-3.5">
                  {f.daysRemaining !== null ? (
                    <span style={{ 
                      color: f.daysRemaining <= 7 ? '#c8384a' : '#7e7b73',
                      fontWeight: f.daysRemaining <= 7 ? 600 : 400
                    }}>
                      {f.daysRemaining} {f.daysRemaining === 1 ? 'dia' : 'dias'}
                    </span>
                  ) : (
                    <span style={{ color: '#d8d4c8' }}>—</span>
                  )}
                </td>
                <td className="px-5 py-3.5">
                  <span className="flex items-center gap-1.5" style={{ color: '#85837d' }}>
                    <Users className="h-3.5 w-3.5" />
                    {f.memberCount}
                  </span>
                </td>
                <td className="px-5 py-3.5"><StatusBadge status={f.status} labels={{ active: 'Ativo', suspended: 'Suspenso', inactive: 'Inativo' }} /></td>
                <td className="px-5 py-3.5">
                  {f.subscriptionStatus ? <StatusBadge status={f.subscriptionStatus} /> : <span style={{ color: '#d8d4c8' }}>—</span>}
                </td>
                <td className="px-5 py-3.5" style={{ color: '#85837d' }}>
                  {new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium' }).format(f.createdAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
