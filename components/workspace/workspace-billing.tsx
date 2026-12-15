'use client'

import { createContext, useContext } from 'react'
import type { BillingNotice } from '@/lib/subscription-core'

type WorkspaceBillingValue = {
  modules: string[] | null
  notice: BillingNotice | null
  isFirmAdmin: boolean
  twoFactorEnabled: boolean
}

const WorkspaceBillingContext = createContext<WorkspaceBillingValue>({ modules: null, notice: null, isFirmAdmin: false, twoFactorEnabled: false })

export function WorkspaceBillingProvider({ modules, notice, isFirmAdmin, twoFactorEnabled, children }: WorkspaceBillingValue & { children: React.ReactNode }) {
  return <WorkspaceBillingContext.Provider value={{ modules, notice, isFirmAdmin, twoFactorEnabled }}>{children}</WorkspaceBillingContext.Provider>
}

export function useWorkspaceBilling() {
  return useContext(WorkspaceBillingContext)
}