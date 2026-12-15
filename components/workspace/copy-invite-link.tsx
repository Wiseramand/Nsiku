'use client'

import { useState } from 'react'

export function CopyInviteLink({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)

  return (
    <button
      className="button-secondary invite-copy-button"
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(value)
        setCopied(true)
      }}
    >
      {copied ? 'Copiado' : 'Copiar link'}
    </button>
  )
}
