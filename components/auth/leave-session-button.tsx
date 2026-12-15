'use client'

import { useRouter } from 'next/navigation'
import { signOut } from '@/lib/auth-client'

export function LeaveSessionButton({ label = 'Sair desta conta' }: { label?: string }) {
  const router = useRouter()

  return (
    <button
      className="button-secondary"
      type="button"
      onClick={async () => {
        await signOut()
        router.push('/sign-in')
        router.refresh()
      }}
    >
      {label}
    </button>
  )
}
