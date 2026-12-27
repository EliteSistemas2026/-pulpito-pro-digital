import { currentUserId } from '@/lib/auth'
import { UnauthorizedError } from '@/lib/errors'

export async function requireUserId(): Promise<string> {
  const userId = await currentUserId()
  if (!userId) throw new UnauthorizedError()
  return userId
}
