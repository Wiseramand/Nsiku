type StatusBadgeProps = {
  status: string
  labels?: Record<string, string>
}

// Cores alinhadas com a paleta NSIKU
const statusStyles: Record<string, { bg: string; color: string }> = {
  active:    { bg: 'rgba(95,118,94,0.12)',   color: '#3d5c3c' },
  trial:     { bg: 'rgba(152,121,68,0.12)',  color: '#7a5c2a' },
  pending:   { bg: 'rgba(152,121,68,0.15)',  color: '#987944' },
  past_due:  { bg: 'rgba(154,63,54,0.12)',   color: '#7a3028' },
  suspended: { bg: 'rgba(133,131,125,0.12)', color: '#5a5850' },
  cancelled: { bg: 'rgba(154,63,54,0.12)',   color: '#9a3f36' },
  expired:   { bg: 'rgba(133,131,125,0.1)',  color: '#85837d' },
  draft:     { bg: 'rgba(133,131,125,0.1)',  color: '#85837d' },
  submitted: { bg: 'rgba(152,121,68,0.12)',  color: '#987944' },
  verified:  { bg: 'rgba(95,118,94,0.12)',   color: '#3d5c3c' },
  confirmed: { bg: 'rgba(95,118,94,0.12)',   color: '#3d5c3c' },
  rejected:  { bg: 'rgba(154,63,54,0.12)',   color: '#9a3f36' },
  failed:    { bg: 'rgba(154,63,54,0.12)',   color: '#9a3f36' },
}

const defaultLabels: Record<string, string> = {
  active: 'Ativa', trial: 'Teste', pending: 'Pendente',
  past_due: 'Em atraso', suspended: 'Suspensa', cancelled: 'Cancelada',
  expired: 'Expirada', draft: 'Rascunho', submitted: 'Submetido',
  verified: 'Verificado', confirmed: 'Confirmado', rejected: 'Rejeitado', failed: 'Falhou',
}

export function StatusBadge({ status, labels = defaultLabels }: StatusBadgeProps) {
  const s = statusStyles[status] ?? { bg: 'rgba(133,131,125,0.1)', color: '#85837d' }
  const label = labels[status] ?? defaultLabels[status] ?? status

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold"
      style={{ background: s.bg, color: s.color, fontSize: 9, letterSpacing: '0.08em' }}
    >
      {label.toUpperCase()}
    </span>
  )
}
