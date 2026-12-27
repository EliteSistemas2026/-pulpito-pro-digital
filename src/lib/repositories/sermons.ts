import { db, audit, requireOwned } from './core'
import { AppError, ConflictError } from '@/lib/errors'
import type { SermonRecord, SermonStatus, SermonType, SermonVersionRecord, TagRecord } from '@/lib/types'
import { extractPlainText } from '@/lib/documents/tiptap-utils'

export interface SermonInput {
  title?: string
  subtitle?: string | null
  mainVerse?: string | null
  additionalVerses?: string[]
  theme?: string | null
  bibleBook?: string | null
  sermonType?: SermonType
  category?: string | null
  author?: string | null
  content?: Record<string, unknown>
  notes?: string | null
  estimatedMinutes?: number
  status?: SermonStatus
  folderId?: string | null
  isFavorite?: boolean
  isPinned?: boolean
  isArchived?: boolean
  tags?: string[]
  tagIds?: string[]
  sourceDocumentId?: string | null
  expectedVersion?: number
}

export interface SermonFilters {
  folderId?: string | null
  status?: SermonStatus
  sermonType?: SermonType
  bibleBook?: string
  favorite?: boolean
  pinned?: boolean
  archived?: boolean
  includeDeleted?: boolean
  tagId?: string
  orderBy?: 'updatedAt' | 'createdAt' | 'title' | 'lastMinisteredAt'
  order?: 'asc' | 'desc'
  take?: number
  skip?: number
}

function emptyDoc(): Record<string, unknown> {
  return { type: 'doc', content: [{ type: 'paragraph' }] }
}

export async function listSermons(userId: string, filters: SermonFilters = {}): Promise<SermonRecord[]> {
  const where: Record<string, unknown> = { userId }
  if (!filters.includeDeleted) where.deletedAt = null
  if (filters.folderId !== undefined) where.folderId = filters.folderId
  if (filters.status) where.status = filters.status
  if (filters.sermonType) where.sermonType = filters.sermonType
  if (filters.bibleBook) where.bibleBook = filters.bibleBook
  if (filters.favorite) where.isFavorite = true
  if (filters.pinned) where.isPinned = true
  if (filters.archived !== undefined) where.isArchived = filters.archived
  if (filters.tagId) {
    const links = await db().findMany('sermon_tags', { where: { tagId: filters.tagId } })
    where.id = { in: links.map((l) => l.sermonId) }
  }
  const field = filters.orderBy ?? 'updatedAt'
  const dir = filters.order ?? 'desc'
  const rows = await db().findMany('sermons', {
    where,
    orderBy: [{ isPinned: 'desc' }, { [field]: dir }],
    take: filters.take,
    skip: filters.skip,
  })
  return rows
}

export async function getSermon(userId: string, id: string): Promise<SermonRecord> {
  return requireOwned('sermons', id, userId)
}

export async function getSermonWithTags(userId: string, id: string): Promise<{ sermon: SermonRecord; tags: TagRecord[] }> {
  const sermon = await requireOwned('sermons', id, userId)
  const links = await db().findMany('sermon_tags', { where: { sermonId: id } })
  const tags = links.length
    ? await db().findMany('tags', { where: { id: { in: links.map((l) => l.tagId) }, userId }, orderBy: { name: 'asc' } })
    : []
  return { sermon, tags }
}

async function setSermonTags(userId: string, sermonId: string, names?: string[], tagIds?: string[]): Promise<void> {
  const desiredIds = new Set<string>()
  if (tagIds?.length) {
    const valid = await db().findMany('tags', { where: { userId, id: { in: tagIds } } })
    for (const tag of valid) desiredIds.add(tag.id)
  }
  if (names?.length) {
    for (const raw of names) {
      const name = raw.trim().slice(0, 40)
      if (!name) continue
      let tag = await db().findFirst('tags', { userId, name })
      if (!tag) tag = await db().create('tags', { userId, name, color: '#C9A227' })
      desiredIds.add(tag.id)
    }
  }
  const current = await db().findMany('sermon_tags', { where: { sermonId } })
  const currentIds = new Set(current.map((c) => c.tagId))
  for (const id of currentIds) {
    if (!desiredIds.has(id)) await db().deleteMany('sermon_tags', { sermonId, tagId: id })
  }
  for (const id of desiredIds) {
    if (!currentIds.has(id)) await db().create('sermon_tags', { sermonId, tagId: id })
  }
}

export async function createSermon(userId: string, input: SermonInput = {}): Promise<SermonRecord> {
  if (input.folderId) await requireOwned('folders', input.folderId, userId)
  const content = input.content ?? emptyDoc()
  const plainText = extractPlainText(content)
  const sermon = await db().create('sermons', {
    userId,
    folderId: input.folderId ?? null,
    title: (input.title?.trim() || 'Novo sermão').slice(0, 200),
    subtitle: input.subtitle ?? null,
    mainVerse: input.mainVerse ?? null,
    additionalVerses: input.additionalVerses ?? [],
    theme: input.theme ?? null,
    bibleBook: input.bibleBook ?? null,
    sermonType: input.sermonType ?? 'EXPOSITIVO',
    category: input.category ?? null,
    author: input.author ?? null,
    content,
    plainText,
    notes: input.notes ?? null,
    estimatedMinutes: Number(input.estimatedMinutes ?? 30),
    status: input.status ?? 'RASCUNHO',
    isFavorite: Boolean(input.isFavorite),
    isPinned: Boolean(input.isPinned),
    isArchived: Boolean(input.isArchived),
    sourceDocumentId: input.sourceDocumentId ?? null,
    deletedAt: null,
    lastMinisteredAt: null,
    version: 1,
  })
  if (input.tags?.length || input.tagIds?.length) {
    await setSermonTags(userId, sermon.id, input.tags, input.tagIds)
  }
  await createSermonVersion(userId, sermon, 'Versão inicial', false)
  await audit(userId, 'sermon.create', 'sermon', sermon.id, { title: sermon.title })
  return sermon
}

export async function updateSermon(
  userId: string,
  id: string,
  input: SermonInput,
): Promise<SermonRecord> {
  const existing = await requireOwned('sermons', id, userId)
  if (input.expectedVersion !== undefined && input.expectedVersion !== existing.version) {
    throw new ConflictError()
  }
  if (input.folderId !== undefined && input.folderId !== null) {
    await requireOwned('folders', input.folderId, userId)
  }
  const update: Record<string, unknown> = { version: existing.version + 1 }
  const fields = [
    'title', 'subtitle', 'mainVerse', 'additionalVerses', 'theme', 'bibleBook',
    'sermonType', 'category', 'author', 'notes', 'estimatedMinutes', 'status',
    'isFavorite', 'isPinned', 'isArchived', 'folderId', 'sourceDocumentId',
  ] as const
  for (const field of fields) {
    if (input[field] !== undefined) {
      update[field] = field === 'title' ? String(input[field]).trim().slice(0, 200) : input[field]
    }
  }
  if (input.content !== undefined) {
    update.content = input.content
    update.plainText = extractPlainText(input.content)
  }
  const updated = await db().update('sermons', id, update)
  if (input.tags !== undefined || input.tagIds !== undefined) {
    await setSermonTags(userId, id, input.tags, input.tagIds)
  }
  const versionsCount = await db().count('sermon_versions', { sermonId: id })
  if (versionsCount === 0 || updated.version % 20 === 0) {
    await createSermonVersion(userId, updated, `Salvamento automático v${updated.version}`, false)
  }
  await audit(userId, 'sermon.update', 'sermon', id, Object.keys(update))
  return updated
}

export async function duplicateSermon(userId: string, id: string): Promise<SermonRecord> {
  const original = await requireOwned('sermons', id, userId)
  const { tags } = await getSermonWithTags(userId, id)
  const copy = await db().create('sermons', {
    ...original,
    id: undefined,
    title: `${original.title} (cópia)`,
    isFavorite: false,
    isPinned: false,
    version: 1,
    createdAt: undefined,
    updatedAt: undefined,
  })
  await setSermonTags(userId, copy.id, undefined, tags.map((t) => t.id))
  await createSermonVersion(userId, copy, 'Cópia do sermão', false)
  await audit(userId, 'sermon.duplicate', 'sermon', id, { copyId: copy.id })
  return copy
}

export async function softDeleteSermon(userId: string, id: string): Promise<void> {
  await requireOwned('sermons', id, userId)
  await db().update('sermons', id, { deletedAt: new Date(), isPinned: false })
  await audit(userId, 'sermon.delete', 'sermon', id)
}

export async function restoreSermon(userId: string, id: string): Promise<SermonRecord> {
  const sermon = await requireOwned('sermons', id, userId)
  if (sermon.folderId) {
    const folder = await db().findFirst('folders', { id: sermon.folderId, userId })
    if (!folder || folder.deletedAt) {
      const { restoreFolder } = await import('./folders')
      if (folder?.deletedAt) await restoreFolder(userId, folder.id)
      else sermon.folderId = null
    }
  }
  const updated = await db().update('sermons', id, { deletedAt: null, folderId: sermon.folderId })
  await audit(userId, 'sermon.restore', 'sermon', id)
  return updated
}

export async function permanentDeleteSermon(userId: string, id: string): Promise<void> {
  await requireOwned('sermons', id, userId)
  await db().deleteMany('sermon_tags', { sermonId: id })
  await db().deleteMany('sermon_versions', { sermonId: id })
  await db().deleteMany('sermons', { id, userId })
  await audit(userId, 'sermon.purge', 'sermon', id)
}

export async function createSermonVersion(
  userId: string,
  sermon: SermonRecord,
  label?: string,
  isPreserved = false,
  note?: string,
): Promise<SermonVersionRecord> {
  const last = await db().findFirst('sermon_versions', {
    sermonId: sermon.id,
  } as Record<string, unknown>)
  const versions = await db().findMany('sermon_versions', { where: { sermonId: sermon.id } })
  const nextNumber = Math.max(0, ...versions.map((v) => v.versionNumber), last?.versionNumber ?? 0) + 1
  return db().create('sermon_versions', {
    sermonId: sermon.id,
    userId,
    versionNumber: nextNumber,
    title: sermon.title,
    content: sermon.content,
    label: label ?? `Versão ${nextNumber}`,
    note: note ?? null,
    isPreserved,
  })
}

export async function listSermonVersions(userId: string, sermonId: string): Promise<SermonVersionRecord[]> {
  await requireOwned('sermons', sermonId, userId)
  return db().findMany('sermon_versions', {
    where: { sermonId, userId },
    orderBy: { versionNumber: 'desc' },
  })
}

export async function restoreSermonVersion(
  userId: string,
  sermonId: string,
  versionId: string,
): Promise<SermonRecord> {
  const sermon = await requireOwned('sermons', sermonId, userId)
  const version = await db().findFirst('sermon_versions', { id: versionId, sermonId, userId })
  if (!version) throw new AppError('Versão não encontrada.', 404)
  const restored = await db().update('sermons', sermonId, {
    title: version.title,
    content: version.content,
    plainText: extractPlainText(version.content),
    version: sermon.version + 1,
  })
  await createSermonVersion(userId, restored, `Restauração da versão ${version.versionNumber}`, true)
  await audit(userId, 'sermon.version.restore', 'sermon', sermonId, { versionId })
  return restored
}

export async function listTemplates(userId: string) {
  return db().findMany('sermon_templates', { where: { userId }, orderBy: { createdAt: 'asc' } })
}

export async function createTemplate(
  userId: string,
  input: { name: string; description?: string; category?: string; content: Record<string, unknown>; isDefault?: boolean },
) {
  const name = input.name?.trim()
  if (!name) throw new AppError('Informe o nome do modelo.')
  return db().create('sermon_templates', {
    userId,
    name: name.slice(0, 120),
    description: input.description ?? null,
    category: input.category ?? null,
    content: input.content,
    isDefault: Boolean(input.isDefault),
  })
}

export async function deleteTemplate(userId: string, id: string): Promise<void> {
  await requireOwned('sermon_templates', id, userId)
  await db().deleteMany('sermon_templates', { id, userId })
}

export async function listTags(userId: string): Promise<TagRecord[]> {
  return db().findMany('tags', { where: { userId }, orderBy: { name: 'asc' } })
}

export async function createTag(userId: string, name: string, color = '#C9A227'): Promise<TagRecord> {
  const clean = name.trim().slice(0, 40)
  if (!clean) throw new AppError('Informe o nome da tag.')
  const existing = await db().findFirst('tags', { userId, name: clean })
  if (existing) return existing
  return db().create('tags', { userId, name: clean, color })
}

export async function deleteTag(userId: string, id: string): Promise<void> {
  await requireOwned('tags', id, userId)
  await db().deleteMany('sermon_tags', { tagId: id })
  await db().deleteMany('tags', { id, userId })
}
