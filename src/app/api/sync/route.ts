import { route, jsonBody } from '@/lib/api-utils'
import { listSyncOperations, enqueueSyncOperation } from '@/lib/repositories/life'
import { getSermon, updateSermon } from '@/lib/repositories/sermons'
import { getFolder, updateFolder } from '@/lib/repositories/folders'
import { getDocument, updateDocument } from '@/lib/repositories/documents'
import { z } from 'zod'

const enqueueSchema = z.object({
  entityType: z.enum(['SERMON', 'FOLDER', 'DOCUMENT']),
  entityId: z.string().uuid(),
  action: z.string().max(40),
  payload: z.unknown(),
  baseVersion: z.number().int().min(1).optional(),
})

export const GET = route(async (userId, request) => {
  const status = new URL(request.url).searchParams.get('status') as 'PENDENTE' | 'SINCRONIZADO' | 'CONFLITO' | 'ERRO' | null
  return Response.json({ operations: await listSyncOperations(userId, status ?? undefined) })
})

export const POST = route(async (userId, request) => {
  const body = await jsonBody(request)
  if (body.action === 'aplicar') {
    const op = z.object({ id: z.string().uuid() }).parse(body)
    const operations = await listSyncOperations(userId)
    const target = operations.find((o) => o.id === op.id)
    if (!target) return Response.json({ error: 'Operação não encontrada.' }, { status: 404 })
    const payload = (target.payload ?? {}) as Record<string, unknown>
    const baseVersion = Number(target.baseVersion ?? 1)
    try {
      if (target.entityType === 'SERMON') {
        const current = await getSermon(userId, target.entityId)
        if (current.version > baseVersion) {
          return Response.json({ conflict: true, server: current, operation: target })
        }
        await updateSermon(userId, target.entityId, { ...payload, expectedVersion: baseVersion })
      } else if (target.entityType === 'FOLDER') {
        const current = await getFolder(userId, target.entityId)
        if (current.version > baseVersion) {
          return Response.json({ conflict: true, server: current, operation: target })
        }
        await updateFolder(userId, target.entityId, { ...payload, expectedVersion: baseVersion })
      } else if (target.entityType === 'DOCUMENT') {
        const current = await getDocument(userId, target.entityId)
        if (current.version > baseVersion) {
          return Response.json({ conflict: true, server: current, operation: target })
        }
        await updateDocument(userId, target.entityId, { ...payload, expectedVersion: baseVersion })
      }
      const { db } = await import('@/lib/repositories/core')
      await db().update('sync_operations', target.id, { status: 'SINCRONIZADO', errorMessage: null })
      return Response.json({ synced: true })
    } catch (error) {
      const { db } = await import('@/lib/repositories/core')
      await db().update('sync_operations', target.id, {
        status: error instanceof Error && error.message.includes('versão') ? 'CONFLITO' : 'ERRO',
        errorMessage: error instanceof Error ? error.message : 'Falha ao sincronizar.',
      })
      throw error
    }
  }
  const input = enqueueSchema.parse(body)
  const operation = await enqueueSyncOperation(userId, { ...input, payload: input.payload ?? null })
  return Response.json({ operation }, { status: 201 })
})
