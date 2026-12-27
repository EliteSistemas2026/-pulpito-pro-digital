import { db, requireOwned, audit } from './core'
import { AppError, ConflictError } from '@/lib/errors'
import type { FolderRecord } from '@/lib/types'

const TRASH_DAYS = 30

export interface FolderInput {
  name: string
  parentId?: string | null
  color?: string
  icon?: string
  isFavorite?: boolean
}

function color(value?: string): string {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#C9A227'
}

export async function listFolders(
  userId: string,
  options: { parentId?: string | null; includeDeleted?: boolean; all?: boolean } = {},
): Promise<FolderRecord[]> {
  const where: Record<string, unknown> = { userId }
  if (!options.includeDeleted) where.deletedAt = null
  if (!options.all) where.parentId = options.parentId ?? null
  const orderBy: Array<Record<string, 'asc' | 'desc'>> = [{ sortOrder: 'asc' }, { name: 'asc' }]
  return db().findMany('folders', { where, orderBy })
}

export async function getFolder(userId: string, id: string): Promise<FolderRecord> {
  return requireOwned('folders', id, userId)
}

export async function getFolderBreadcrumbs(userId: string, id: string | null): Promise<FolderRecord[]> {
  const trail: FolderRecord[] = []
  let currentId = id
  const visited = new Set<string>()
  while (currentId) {
    if (visited.has(currentId)) break
    visited.add(currentId)
    const folder = await requireOwned('folders', currentId, userId)
    trail.unshift(folder)
    currentId = folder.parentId
  }
  return trail
}

export async function isDescendant(userId: string, candidateId: string, ancestorId: string): Promise<boolean> {
  let current = await db().findFirst('folders', { id: candidateId, userId })
  const visited = new Set<string>()
  while (current?.parentId) {
    if (current.parentId === ancestorId) return true
    if (visited.has(current.parentId)) return false
    visited.add(current.parentId)
    current = await db().findFirst('folders', { id: current.parentId, userId })
  }
  return false
}

export async function createFolder(userId: string, input: FolderInput): Promise<FolderRecord> {
  const name = input.name?.trim()
  if (!name) throw new AppError('Informe o nome da pasta.')
  if (input.parentId) {
    const parent = await requireOwned('folders', input.parentId, userId)
    if (parent.deletedAt) throw new AppError('Não é possível criar subpastas em uma pasta excluída.')
  }
  const count = await db().count('folders', { userId, parentId: input.parentId ?? null })
  const folder = await db().create('folders', {
    userId,
    parentId: input.parentId ?? null,
    name: name.slice(0, 120),
    color: color(input.color),
    icon: input.icon?.slice(0, 40) || 'folder',
    isFavorite: Boolean(input.isFavorite),
    sortOrder: count,
    deletedAt: null,
    version: 1,
  })
  await audit(userId, 'folder.create', 'folder', folder.id, { name: folder.name })
  return folder
}

export async function updateFolder(
  userId: string,
  id: string,
  input: Partial<FolderInput> & { expectedVersion?: number },
): Promise<FolderRecord> {
  const existing = await requireOwned('folders', id, userId)
  if (input.expectedVersion !== undefined && input.expectedVersion !== existing.version) {
    throw new ConflictError()
  }
  const data: Record<string, unknown> = { version: existing.version + 1 }
  if (input.name !== undefined) {
    const name = input.name.trim()
    if (!name) throw new AppError('O nome da pasta não pode ficar vazio.')
    data.name = name.slice(0, 120)
  }
  if (input.color !== undefined) data.color = color(input.color)
  if (input.icon !== undefined) data.icon = input.icon.slice(0, 40)
  if (input.isFavorite !== undefined) data.isFavorite = Boolean(input.isFavorite)
  if (input.parentId !== undefined && input.parentId !== existing.parentId) {
    if (input.parentId) {
      if (input.parentId === id) throw new AppError('Uma pasta não pode ser movida para dentro de si mesma.')
      await requireOwned('folders', input.parentId, userId)
      if (await isDescendant(userId, input.parentId, id)) {
        throw new AppError('Não é possível mover uma pasta para uma de suas subpastas.', 400, 'CIRCULAR_FOLDER')
      }
    }
    data.parentId = input.parentId
  }
  const updated = await db().update('folders', id, data)
  await audit(userId, 'folder.update', 'folder', id, Object.keys(data))
  return updated
}

export async function moveFolder(userId: string, id: string, parentId: string | null): Promise<FolderRecord> {
  return updateFolder(userId, id, { parentId })
}

async function collectDescendantIds(userId: string, rootId: string): Promise<string[]> {
  const all = await db().findMany('folders', { where: { userId, deletedAt: null } })
  const ids = new Set<string>([rootId])
  let changed = true
  while (changed) {
    changed = false
    for (const folder of all) {
      if (folder.parentId && ids.has(folder.parentId) && !ids.has(folder.id)) {
        ids.add(folder.id)
        changed = true
      }
    }
  }
  return Array.from(ids)
}

export async function duplicateFolder(userId: string, id: string): Promise<FolderRecord> {
  const root = await requireOwned('folders', id, userId)
  const ids = await collectDescendantIds(userId, id)
  const all = await db().findMany('folders', { where: { userId, id: { in: ids } } })
  const map = new Map<string, string>()
  const sorted = all.sort((a, b) => (a.parentId ? 1 : 0) - (b.parentId ? 1 : 0))
  for (const folder of sorted) {
    if (folder.id === id) continue
    const copy = await db().create('folders', {
      userId,
      parentId: folder.parentId ? map.get(folder.parentId) ?? root.parentId : root.parentId,
      name: folder.name,
      color: folder.color,
      icon: folder.icon,
      isFavorite: false,
      sortOrder: folder.sortOrder,
      deletedAt: null,
      version: 1,
    })
    map.set(folder.id, copy.id)
  }
  const rootCopy = await db().create('folders', {
    userId,
    parentId: root.parentId,
    name: `${root.name} (cópia)`,
    color: root.color,
    icon: root.icon,
    isFavorite: false,
    sortOrder: root.sortOrder + 1,
    deletedAt: null,
    version: 1,
  })
  map.set(root.id, rootCopy.id)
  // Corrige subpastas copiadas cujo parentId era a raiz original.
  for (const folder of all) {
    if (folder.id === id) continue
    const copyId = map.get(folder.id)
    if (copyId && folder.parentId === id) {
      const found = await db().findFirst('folders', { id: copyId })
      if (found) await db().update('folders', copyId, { parentId: rootCopy.id })
    }
  }
  // Duplica sermões e documentos contidos nas pastas.
  const sermons = await db().findMany('sermons', { where: { userId, folderId: { in: ids }, deletedAt: null } })
  for (const sermon of sermons) {
    await db().create('sermons', {
      ...sermon,
      id: undefined,
      folderId: map.get(sermon.folderId ?? '') ?? rootCopy.id,
      title: `${sermon.title} (cópia)`,
      isFavorite: false,
      isPinned: false,
      version: 1,
      createdAt: undefined,
      updatedAt: undefined,
    })
  }
  const documents = await db().findMany('documents', { where: { userId, folderId: { in: ids }, deletedAt: null } })
  for (const document of documents) {
    await db().create('documents', {
      ...document,
      id: undefined,
      folderId: map.get(document.folderId ?? '') ?? rootCopy.id,
      name: `${document.name} (cópia)`,
      isFavorite: false,
      version: 1,
      createdAt: undefined,
      updatedAt: undefined,
    })
  }
  await audit(userId, 'folder.duplicate', 'folder', id, { copyId: rootCopy.id })
  return rootCopy
}

export async function softDeleteFolder(userId: string, id: string): Promise<void> {
  await requireOwned('folders', id, userId)
  const ids = await collectDescendantIds(userId, id)
  const now = new Date()
  await db().updateMany('folders', { userId, id: { in: ids } }, { deletedAt: now, version: { increment: 1 } })
  await db().updateMany('sermons', { userId, folderId: { in: ids }, deletedAt: null }, { deletedAt: now, version: { increment: 1 } })
  await db().updateMany('documents', { userId, folderId: { in: ids }, deletedAt: null }, { deletedAt: now, version: { increment: 1 } })
  await audit(userId, 'folder.delete', 'folder', id)
}

export async function restoreFolder(userId: string, id: string): Promise<FolderRecord> {
  const folder = await requireOwned('folders', id, userId)
  if (!folder.deletedAt) return folder
  const ids = await collectDescendantIds(userId, id)
  // Se o pai ainda estiver na lixeira, restaura também a cadeia de ancestrais.
  if (folder.parentId) {
    const parent = await db().findFirst('folders', { id: folder.parentId, userId })
    if (parent?.deletedAt) await restoreFolder(userId, parent.id)
  }
  await db().updateMany('folders', { userId, id: { in: ids } }, { deletedAt: null, version: { increment: 1 } })
  await db().updateMany('sermons', { userId, folderId: { in: ids } }, { deletedAt: null, version: { increment: 1 } })
  await db().updateMany('documents', { userId, folderId: { in: ids } }, { deletedAt: null, version: { increment: 1 } })
  await audit(userId, 'folder.restore', 'folder', id)
  return (await db().findFirst('folders', { id, userId }))!
}

export async function purgeExpiredTrash(userId: string): Promise<number> {
  const cutoff = new Date(Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000)
  let count = 0
  for (const collection of ['folders', 'sermons', 'documents'] as const) {
    const expired = await db().findMany(collection, {
      where: { userId, deletedAt: { lt: cutoff } } as Record<string, unknown>,
    })
    for (const item of expired) {
      await db().deleteMany(collection, { id: item.id } as Record<string, unknown>)
      count++
    }
  }
  return count
}

export async function createInitialFolderStructure(userId: string): Promise<FolderRecord[]> {
  const structure: Array<{ name: string; color: string; children?: string[] }> = [
    {
      name: 'Sermões', color: '#0B1F3A', children: [
        'Antigo Testamento', 'Novo Testamento', 'Sermões Temáticos', 'Sermões Expositivos',
        'Sermões Textuais', 'Campanhas', 'Cultos de Santa Ceia',
      ],
    },
    {
      name: 'Estudos Bíblicos', color: '#C9A227', children: [
        'Escola Bíblica Dominical', 'Adultos', 'Jovens', 'Discipulado',
      ],
    },
  ]
  const created: FolderRecord[] = []
  for (const root of structure) {
    const existing = await db().findFirst('folders', { userId, parentId: null, name: root.name, deletedAt: null })
    const parent = existing ?? await createFolder(userId, { name: root.name, color: root.color })
    created.push(parent)
    for (const child of root.children ?? []) {
      const exists = await db().findFirst('folders', { userId, parentId: parent.id, name: child, deletedAt: null })
      if (!exists) created.push(await createFolder(userId, { name: child, parentId: parent.id, color: root.color }))
    }
  }
  return created
}

export async function moveDocumentToFolder(
  userId: string,
  documentId: string,
  folderId: string | null,
): Promise<void> {
  if (folderId) await requireOwned('folders', folderId, userId)
  const document = await requireOwned('documents', documentId, userId)
  if (document.folderId === folderId) return
  await db().update('documents', documentId, { folderId, version: document.version + 1 })
  await audit(userId, 'document.move', 'document', documentId, { folderId })
}

export async function moveSermonToFolder(
  userId: string,
  sermonId: string,
  folderId: string | null,
): Promise<void> {
  if (folderId) await requireOwned('folders', folderId, userId)
  const sermon = await requireOwned('sermons', sermonId, userId)
  if (sermon.folderId === folderId) return
  await db().update('sermons', sermonId, { folderId, version: sermon.version + 1 })
  await audit(userId, 'sermon.move', 'sermon', sermonId, { folderId })
}
