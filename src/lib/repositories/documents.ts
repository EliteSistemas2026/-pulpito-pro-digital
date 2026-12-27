import { db, audit, requireOwned } from './core'
import { AppError } from '@/lib/errors'
import type { DocumentKind, DocumentRecord, DocumentAnnotationRecord } from '@/lib/types'

export interface DocumentInput {
  name: string
  kind: DocumentKind
  mimeType: string
  sizeBytes: number
  storageKey: string
  originalStorageKey?: string | null
  originalName?: string | null
  folderId?: string | null
  pageCount?: number | null
  content?: Record<string, unknown> | null
  plainText?: string | null
  importWarnings?: string[]
}

export async function listDocuments(
  userId: string,
  options: { folderId?: string | null; includeDeleted?: boolean; kind?: DocumentKind; take?: number } = {},
): Promise<DocumentRecord[]> {
  const where: Record<string, unknown> = { userId }
  if (!options.includeDeleted) where.deletedAt = null
  if (options.folderId !== undefined) where.folderId = options.folderId
  if (options.kind) where.kind = options.kind
  return db().findMany('documents', { where, orderBy: { updatedAt: 'desc' }, take: options.take })
}

export async function getDocument(userId: string, id: string): Promise<DocumentRecord> {
  return requireOwned('documents', id, userId)
}

export async function createDocument(userId: string, input: DocumentInput): Promise<DocumentRecord> {
  if (input.folderId) await requireOwned('folders', input.folderId, userId)
  const document = await db().create('documents', {
    userId,
    folderId: input.folderId ?? null,
    name: input.name.trim().slice(0, 200),
    kind: input.kind,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    storageKey: input.storageKey,
    originalStorageKey: input.originalStorageKey ?? null,
    originalName: input.originalName ?? null,
    pageCount: input.pageCount ?? null,
    currentPage: 1,
    content: input.content ?? null,
    plainText: input.plainText ?? null,
    isFavorite: false,
    importWarnings: input.importWarnings ?? [],
    deletedAt: null,
    version: 1,
  })
  await audit(userId, 'document.create', 'document', document.id, { kind: document.kind, name: document.name })
  return document
}

export async function updateDocument(
  userId: string,
  id: string,
  input: Partial<DocumentInput> & {
    currentPage?: number
    isFavorite?: boolean
    expectedVersion?: number
  },
): Promise<DocumentRecord> {
  const existing = await requireOwned('documents', id, userId)
  if (input.expectedVersion !== undefined && input.expectedVersion !== existing.version) {
    throw new AppError('O documento foi alterado em outro dispositivo. Atualize antes de salvar.', 409, 'VERSION_CONFLICT')
  }
  const data: Record<string, unknown> = { version: existing.version + 1 }
  for (const field of [
    'name', 'folderId', 'pageCount', 'currentPage', 'content', 'plainText',
    'isFavorite', 'importWarnings', 'originalStorageKey', 'originalName',
  ] as const) {
    if (input[field] !== undefined) data[field] = input[field]
  }
  const updated = await db().update('documents', id, data)
  await audit(userId, 'document.update', 'document', id, Object.keys(data))
  return updated
}

export async function softDeleteDocument(userId: string, id: string): Promise<void> {
  await requireOwned('documents', id, userId)
  await db().update('documents', id, { deletedAt: new Date() })
  await audit(userId, 'document.delete', 'document', id)
}

export async function restoreDocument(userId: string, id: string): Promise<DocumentRecord> {
  const document = await requireOwned('documents', id, userId)
  if (document.folderId) {
    const folder = await db().findFirst('folders', { id: document.folderId, userId })
    if (folder?.deletedAt) {
      const { restoreFolder } = await import('./folders')
      await restoreFolder(userId, folder.id)
    }
  }
  const updated = await db().update('documents', id, { deletedAt: null })
  await audit(userId, 'document.restore', 'document', id)
  return updated
}

export async function permanentDeleteDocument(userId: string, id: string): Promise<void> {
  const document = await requireOwned('documents', id, userId)
  await db().deleteMany('document_annotations', { documentId: id })
  await db().deleteMany('documents', { id, userId })
  const { deleteObject } = await import('@/lib/storage')
  await deleteObject(document.storageKey).catch(() => undefined)
  if (document.originalStorageKey) await deleteObject(document.originalStorageKey).catch(() => undefined)
  await audit(userId, 'document.purge', 'document', id)
}

export async function listAnnotations(userId: string, documentId: string): Promise<DocumentAnnotationRecord[]> {
  await requireOwned('documents', documentId, userId)
  return db().findMany('document_annotations', {
    where: { documentId, userId },
    orderBy: { page: 'asc' },
  })
}

export async function createAnnotation(
  userId: string,
  documentId: string,
  input: { type: string; page?: number; color?: string; text?: string; rects?: unknown; comment?: string },
): Promise<DocumentAnnotationRecord> {
  await requireOwned('documents', documentId, userId)
  return db().create('document_annotations', {
    documentId,
    userId,
    type: input.type,
    page: Math.max(1, Number(input.page ?? 1)),
    color: input.color ?? '#FDE047',
    text: input.text ?? null,
    rects: input.rects ?? null,
    comment: input.comment ?? null,
  })
}

export async function deleteAnnotation(userId: string, documentId: string, annotationId: string): Promise<void> {
  await requireOwned('documents', documentId, userId)
  await db().deleteMany('document_annotations', { id: annotationId, documentId, userId })
}
