export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand-lockup${compact ? ' brand-lockup--compact' : ''}`} aria-label="NSIKU Legal Intelligence & Management">
      <svg className="brand-symbol" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <path d="M24 7v32M15 40h18M18 12h12M24 12l-9 5m9-5 9 5M15 17l-7 13h14l-7-13Zm18 0-7 13h14l-7-13Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M7 30c1.4 3.8 3.8 5.7 8 5.7s6.6-1.9 8-5.7M25 30c1.4 3.8 3.8 5.7 8 5.7s6.6-1.9 8-5.7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      <span className="brand-wordmark">NSIKU</span>
      {!compact && <span className="brand-descriptor">LEGAL INTELLIGENCE &amp; MANAGEMENT</span>}
    </div>
  )
}
