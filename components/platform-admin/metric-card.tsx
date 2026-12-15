import { LucideIcon } from 'lucide-react'
import { TrendingUp, TrendingDown } from 'lucide-react'

type MetricCardProps = {
  title: string
  value: string | number
  subtitle?: string
  icon: LucideIcon
  trend?: { value: number; label: string }
  color?: 'gold' | 'green' | 'amber' | 'red' | 'ink' | 'violet'
}

const colorMap = {
  gold:   { border: 'rgba(200,169,106,0.3)', icon: 'rgba(200,169,106,0.12)', iconColor: '#c8a96a', value: '#24231e' },
  green:  { border: 'rgba(95,118,94,0.3)',   icon: 'rgba(95,118,94,0.12)',   iconColor: '#5f765e', value: '#24231e' },
  amber:  { border: 'rgba(180,130,60,0.3)',  icon: 'rgba(180,130,60,0.12)',  iconColor: '#987944', value: '#24231e' },
  red:    { border: 'rgba(154,63,54,0.3)',   icon: 'rgba(154,63,54,0.12)',   iconColor: '#9a3f36', value: '#24231e' },
  ink:    { border: 'rgba(23,23,19,0.15)',   icon: 'rgba(23,23,19,0.06)',    iconColor: '#171713', value: '#24231e' },
  violet: { border: 'rgba(100,80,160,0.25)', icon: 'rgba(100,80,160,0.08)', iconColor: '#6450a0', value: '#24231e' },
}

export function MetricCard({ title, value, subtitle, icon: Icon, trend, color = 'gold' }: MetricCardProps) {
  const c = colorMap[color]

  return (
    <div
      className="relative rounded p-5 transition-shadow hover:shadow-sm"
      style={{ background: '#fffefa', border: `1px solid ${c.border}` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="font-semibold uppercase tracking-widest" style={{ fontSize: 8, letterSpacing: '0.15em', color: '#85837d' }}>
            {title}
          </p>
          <p className="mt-2 font-serif font-normal" style={{ fontSize: 28, lineHeight: 1, color: c.value, fontFamily: 'Georgia, serif' }}>
            {value}
          </p>
          {subtitle && (
            <p className="mt-1.5" style={{ fontSize: 10, color: '#85837d', lineHeight: 1.5 }}>
              {subtitle}
            </p>
          )}
          {trend && (
            <div className="mt-2 flex items-center gap-1.5">
              {trend.value >= 0
                ? <TrendingUp className="h-3 w-3" style={{ color: '#5f765e' }} />
                : <TrendingDown className="h-3 w-3" style={{ color: '#9a3f36' }} />
              }
              <span className="text-xs font-semibold" style={{ color: trend.value >= 0 ? '#5f765e' : '#9a3f36' }}>
                {trend.value >= 0 ? '+' : ''}{trend.value}%
              </span>
              <span style={{ fontSize: 10, color: '#85837d' }}>{trend.label}</span>
            </div>
          )}
        </div>

        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded"
          style={{ background: c.icon }}
        >
          <Icon className="h-5 w-5" style={{ color: c.iconColor }} />
        </div>
      </div>
    </div>
  )
}
