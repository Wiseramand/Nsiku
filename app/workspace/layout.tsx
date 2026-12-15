import { WorkspaceBillingProvider } from '@/components/workspace/workspace-billing'
import { getFirmBilling } from '@/lib/subscription'
import { getWorkspaceContext } from '@/lib/workspace-context'

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const context = await getWorkspaceContext()
  if (!context.workspace?.firm) return children
  const billing = await getFirmBilling(context.workspace.tenantId)
  return (
    <WorkspaceBillingProvider modules={billing.modules} notice={billing.notice} isFirmAdmin={context.workspace.roleCode === 'firm_admin'} twoFactorEnabled={Boolean((context.session.user as { twoFactorEnabled?: boolean }).twoFactorEnabled)}>
      {children}
    </WorkspaceBillingProvider>
  )
}