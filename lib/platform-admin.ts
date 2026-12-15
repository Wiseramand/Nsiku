import 'server-only'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { nsikuPlatformAdmins } from '@/lib/db/schema'

export async function hasPlatformAdminAccess(userId: string) {
  const [admin] = await db
    .select({ userId: nsikuPlatformAdmins.userId })
    .from(nsikuPlatformAdmins)
    .where(and(eq(nsikuPlatformAdmins.userId, userId), eq(nsikuPlatformAdmins.status, 'active')))
    .limit(1)

  return Boolean(admin)
}

export async function requirePlatformAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')
  if (!(await hasPlatformAdminAccess(session.user.id))) redirect('/workspace')
  return session.user
}
