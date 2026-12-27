import { getAdapter, type DataAdapter } from '@/lib/data'
import type { CollectionMap, CollectionName } from '@/lib/types'
import { NotFoundError, UnauthorizedError } from '@/lib/errors'

export function db(): DataAdapter {
  return getAdapter()
}

export async function requireOwned<K extends CollectionName>(
  collection: K,
  id: string,
  userId: string,
): Promise<CollectionMap[K]> {
  const record = await db().findFirst(collection, { id, userId } as Record<string, unknown>)
  if (!record) throw new NotFoundError('Registro não encontrado ou sem permissão de acesso.')
  return record
}

export async function requireUser(userId: string | null | undefined): Promise<string> {
  if (!userId) throw new UnauthorizedError()
  return userId
}

export async function audit(
  userId: string | null,
  action: string,
  entityType?: string,
  entityId?: string,
  metadata?: unknown,
): Promise<void> {
  try {
    await db().create('audit_logs', {
      userId,
      action,
      entityType: entityType ?? null,
      entityId: entityId ?? null,
      ip: null,
      userAgent: null,
      metadata: metadata ?? null,
    })
  } catch (error) {
    // Auditoria não deve bloquear operações do usuário.
    console.warn('[audit] falha ao registrar evento:', error instanceof Error ? error.message : 'desconhecido')
  }
}
