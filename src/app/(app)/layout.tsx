import { redirect } from 'next/navigation'
import { currentUserId } from '@/lib/auth'
import { findUserById } from '@/lib/repositories/life'
import { AppShell } from '@/components/app-shell'

export const dynamic = 'force-dynamic'

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const userId = await currentUserId()
  if (!userId) redirect('/login')
  const user = await findUserById(userId)
  if (!user) redirect('/login')
  return (
    <AppShell user={{ name: user.name, email: user.email, church: user.church }}>
      {children}
    </AppShell>
  )
}
