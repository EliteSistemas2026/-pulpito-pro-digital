import { route, jsonBody } from '@/lib/api-utils'
import {
  getDocument, updateDocument, softDeleteDocument, restoreDocument,
  permanentDeleteDocument, createDocument,
} from '@/lib/repositories/documents'
import { AppError } from '@/lib/errors'
import { z } from 'zod'

type Ctx = { params: Promise<{ id: string }> }

const patchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  folderId: z.string().uuid().nullable().optional(),
  currentPage: z.number().int().min(1).optional(),
  pageCount: z.number().int().min(1).nullable().optional(),
  isFavorite: z.boolean().optional(),
  content: z.record(z.string(), z.unknown()).nullable().optional(),
  plainText: z.string().nullable().optional(),
  expectedVersion: z.number().int().optional(),
})

export const GET = route<Ctx>(async (userId, _request, context) => {
  const { id } = await context.params
  return Response.json({ document: await getDocument(userId, id) })
})

export const PATCH = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  return Response.json({ document: await updateDocument(userId, id, patchSchema.parse(await jsonBody(request))) })
})

export const DELETE = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const permanent = new URL(request.url).searchParams.get('definitivo') === '1'
  if (permanent) await permanentDeleteDocument(userId, id)
  else await softDeleteDocument(userId, id)
  return Response.json({ message: permanent ? 'Documento excluído definitivamente.' : 'Documento movido para a lixeira.' })
})

export const POST = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const body = await jsonBody(request)
  if (body.action === 'restaurar') {
    return Response.json({ document: await restoreDocument(userId, id) })
  }
  if (body.action === 'duplicar') {
    const doc = await getDocument(userId, id)
    const copy = await createDocument(userId, {
      name: doc.name.replace(/(\.[^.]+)?$/, ' (cópia)$1'),
      kind: doc.kind,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      storageKey: doc.storageKey,
      originalStorageKey: doc.originalStorageKey,
      originalName: doc.originalName,
      folderId: doc.folderId,
      pageCount: doc.pageCount,
      content: doc.content,
      plainText: doc.plainText,
      importWarnings: doc.importWarnings,
    })
    return Response.json({ document: copy }, { status: 201 })
  }
  throw new AppError('Ação desconhecida.', 400)
})
