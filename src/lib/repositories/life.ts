import { db, audit, requireOwned } from './core'
import { AppError, NotFoundError } from '@/lib/errors'
import type {
  BibleBookmarkRecord, BibleNoteRecord, CalendarEventRecord, CollectionName, FavoriteKind,
  FavoriteRecord, FolderRecord, PreachingHistoryRecord, ReadingProgressRecord,
  SermonRecord, SyncOperationRecord, UserRecord, UserSettingsRecord, DocumentRecord,
} from '@/lib/types'
export type { FavoriteKind } from '@/lib/types'
import { listSermons } from './sermons'
import { listFolders } from './folders'
import { listDocuments } from './documents'

import { DEFAULT_PREFERENCES } from '@/lib/preferences'
export { DEFAULT_PREFERENCES }

// ─── Usuários e configurações ────────────────────────────────────────────────

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  return db().findFirst('users', { email: email.trim().toLowerCase() })
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  return db().findFirst('users', { id })
}

export async function createUser(input: {
  name: string
  email: string
  passwordHash: string
  ministerialName?: string | null
  church?: string | null
  image?: string | null
}): Promise<UserRecord> {
  const email = input.email.trim().toLowerCase()
  if (await findUserByEmail(email)) throw new AppError('Este e-mail já está cadastrado.', 409, 'EMAIL_IN_USE')
  const user = await db().create('users', {
    name: input.name.trim(),
    email,
    passwordHash: input.passwordHash,
    ministerialName: input.ministerialName ?? null,
    church: input.church ?? null,
    image: input.image ?? null,
    avatarUrl: null,
    emailVerified: null,
    failedLogins: 0,
    lockedUntil: null,
  })
  await db().create('user_settings', {
    userId: user.id,
    theme: 'system',
    defaultFontSize: 18,
    editorFont: 'Inter',
    defaultPreachMinutes: 40,
    teleprompterSpeed: 35,
    autosaveDelayMs: 1200,
    preferences: DEFAULT_PREFERENCES,
    storageUsedBytes: 0,
    storageQuotaBytes: Number(process.env.STORAGE_QUOTA_MB ?? 500) * 1024 * 1024,
  })
  await audit(user.id, 'user.register', 'user', user.id)
  return user
}

export async function updateUser(userId: string, input: Partial<{
  name: string
  ministerialName: string | null
  church: string | null
  avatarUrl: string | null
  image: string | null
  passwordHash: string
}>): Promise<UserRecord> {
  const data: Record<string, unknown> = {}
  for (const key of ['name', 'ministerialName', 'church', 'avatarUrl', 'image', 'passwordHash'] as const) {
    if (input[key] !== undefined) data[key] = input[key]
  }
  return db().update('users', userId, data)
}

export async function recordFailedLogin(userId: string, lockedUntil: Date | null): Promise<void> {
  const user = await findUserById(userId)
  if (!user) return
  await db().update('users', userId, {
    failedLogins: lockedUntil ? 0 : user.failedLogins + 1,
    lockedUntil,
  })
}

export async function createVerificationToken(identifier: string, token: string, expires: Date): Promise<void> {
  await db().create('verification_tokens', { identifier: identifier.toLowerCase(), token, expires })
}

export async function consumeVerificationToken(identifier: string, token: string): Promise<boolean> {
  const found = await db().findFirst('verification_tokens', {
    identifier: identifier.toLowerCase(), token,
  })
  if (!found) return false
  await db().deleteMany('verification_tokens', { identifier: identifier.toLowerCase(), token })
  return (found.expires instanceof Date ? found.expires : new Date(found.expires)).getTime() > Date.now()
}

// Converte campos BigInt em Number para que Response.json não falhe
// ("Do not know how to serialize a BigInt").
function plainSettings(settings: UserSettingsRecord): UserSettingsRecord {
  return {
    ...settings,
    storageUsedBytes: Number(settings.storageUsedBytes),
    storageQuotaBytes: Number(settings.storageQuotaBytes),
  }
}

export async function getSettings(userId: string): Promise<UserSettingsRecord> {
  let settings = await db().findFirst('user_settings', { userId })
  if (!settings) {
    settings = await db().create('user_settings', {
      userId, theme: 'system', defaultFontSize: 18, editorFont: 'Inter',
      defaultPreachMinutes: 40, teleprompterSpeed: 35, autosaveDelayMs: 1200,
      preferences: DEFAULT_PREFERENCES, storageUsedBytes: 0,
      storageQuotaBytes: Number(process.env.STORAGE_QUOTA_MB ?? 500) * 1024 * 1024,
    })
  }
  return plainSettings(settings)
}

export async function updateSettings(
  userId: string,
  input: Partial<{
    theme: string
    defaultFontSize: number
    editorFont: string
    defaultPreachMinutes: number
    teleprompterSpeed: number
    autosaveDelayMs: number
    preferences: Record<string, unknown>
    lastBackupAt: Date | null
  }>,
): Promise<UserSettingsRecord> {
  await getSettings(userId)
  const data: Record<string, unknown> = {}
  for (const key of Object.keys(input) as Array<keyof typeof input>) {
    if (input[key] !== undefined) data[key] = input[key]
  }
  const settings = await db().findFirst('user_settings', { userId })
  return plainSettings(await db().update('user_settings', settings!.id, data))
}

// ─── Favoritos ───────────────────────────────────────────────────────────────

export async function toggleFavorite(
  userId: string,
  kind: FavoriteKind,
  targetId: string,
): Promise<{ favorite: boolean }> {
  const existing = await db().findFirst('favorites', { userId, kind, targetId })
  if (existing) {
    await db().deleteMany('favorites', { userId, kind, targetId })
    if (kind === 'SERMON') await db().updateMany('sermons', { id: targetId, userId }, { isFavorite: false })
    if (kind === 'FOLDER') await db().updateMany('folders', { id: targetId, userId }, { isFavorite: false })
    if (kind === 'DOCUMENT') await db().updateMany('documents', { id: targetId, userId }, { isFavorite: false })
    return { favorite: false }
  }
  await db().create('favorites', { userId, kind, targetId })
  if (kind === 'SERMON') await db().updateMany('sermons', { id: targetId, userId }, { isFavorite: true })
  if (kind === 'FOLDER') await db().updateMany('folders', { id: targetId, userId }, { isFavorite: true })
  if (kind === 'DOCUMENT') await db().updateMany('documents', { id: targetId, userId }, { isFavorite: true })
  return { favorite: true }
}

export async function listFavorites(userId: string, kind?: FavoriteKind): Promise<FavoriteRecord[]> {
  return db().findMany('favorites', {
    where: { userId, ...(kind ? { kind } : {}) },
    orderBy: { createdAt: 'desc' },
  })
}

// ─── Progresso de leitura ────────────────────────────────────────────────────

export async function saveReadingProgress(
  userId: string,
  input: { targetType: 'SERMON' | 'DOCUMENT'; targetId: string; progressPercent?: number; scrollTop?: number; pageNumber?: number },
): Promise<ReadingProgressRecord> {
  const existing = await db().findFirst('reading_progress', {
    userId, targetType: input.targetType, targetId: input.targetId,
  })
  const data = {
    progressPercent: input.progressPercent ?? 0,
    scrollTop: input.scrollTop ?? 0,
    pageNumber: input.pageNumber ?? null,
    lastAccessedAt: new Date(),
  }
  if (existing) {
    return db().update('reading_progress', existing.id, data)
  }
  return db().create('reading_progress', {
    userId, targetType: input.targetType, targetId: input.targetId, ...data,
  })
}

export async function listRecent(userId: string, take = 8) {
  const progress = await db().findMany('reading_progress', {
    where: { userId }, orderBy: { lastAccessedAt: 'desc' }, take,
  })
  const items: Array<{ targetType: string; targetId: string; progressPercent: number; lastAccessedAt: Date; title: string; subtitle: string }> = []
  for (const p of progress) {
    if (p.targetType === 'SERMON') {
      const sermon = await db().findFirst('sermons', { id: p.targetId, userId, deletedAt: null })
      if (sermon) items.push({ targetType: 'SERMON', targetId: p.targetId, progressPercent: p.progressPercent, lastAccessedAt: p.lastAccessedAt, title: sermon.title, subtitle: sermon.mainVerse ?? sermon.status })
    } else {
      const document = await db().findFirst('documents', { id: p.targetId, userId, deletedAt: null })
      if (document) items.push({ targetType: 'DOCUMENT', targetId: p.targetId, progressPercent: p.progressPercent, lastAccessedAt: p.lastAccessedAt, title: document.name, subtitle: document.kind })
    }
  }
  return items
}

// ─── Histórico de ministrações ───────────────────────────────────────────────

export async function createHistory(
  userId: string,
  input: Omit<PreachingHistoryRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
): Promise<PreachingHistoryRecord> {
  if (input.sermonId) await requireOwned('sermons', input.sermonId, userId)
  if (input.documentId) await requireOwned('documents', input.documentId, userId)
  const record = await db().create('preaching_history', { ...input, userId })
  if (input.sermonId) {
    await db().updateMany('sermons', { id: input.sermonId, userId }, {
      lastMinisteredAt: input.ministeredAt,
      status: 'MINISTRADO',
    })
  }
  await audit(userId, 'history.create', 'preaching_history', record.id)
  return record
}

export async function listHistory(
  userId: string,
  filters: { sermonId?: string; church?: string; city?: string; from?: Date; to?: Date } = {},
): Promise<PreachingHistoryRecord[]> {
  const where: Record<string, unknown> = { userId }
  if (filters.sermonId) where.sermonId = filters.sermonId
  if (filters.church) where.church = { contains: filters.church }
  if (filters.city) where.city = { contains: filters.city }
  if (filters.from || filters.to) {
    where.ministeredAt = {
      ...(filters.from ? { gte: filters.from } : {}),
      ...(filters.to ? { lte: filters.to } : {}),
    }
  }
  return db().findMany('preaching_history', { where, orderBy: { ministeredAt: 'desc' } })
}

export async function deleteHistory(userId: string, id: string): Promise<void> {
  await requireOwned('preaching_history', id, userId)
  await db().deleteMany('preaching_history', { id, userId })
}

export async function historyStats(userId: string) {
  const all = await listHistory(userId)
  const totalMinutes = all.reduce((sum, item) => sum + (item.actualMinutes ?? 0), 0)
  const churches = new Set(all.map((i) => i.church).filter(Boolean)).size
  const cities = new Set(all.map((i) => i.city).filter(Boolean)).size
  const bySermon = new Map<string, number>()
  for (const item of all) {
    if (item.sermonId) bySermon.set(item.sermonId, (bySermon.get(item.sermonId) ?? 0) + 1)
  }
  return { total: all.length, totalMinutes, churches, cities, bySermon }
}

// ─── Sessões de pregação ─────────────────────────────────────────────────────

export async function createPreachingSession(
  userId: string,
  input: { sermonId?: string | null; documentId?: string | null; mode?: string; targetSeconds?: number | null },
) {
  return db().create('preaching_sessions', {
    userId,
    sermonId: input.sermonId ?? null,
    documentId: input.documentId ?? null,
    startedAt: new Date(),
    endedAt: null,
    elapsedSeconds: 0,
    mode: input.mode ?? 'CRONOMETRO',
    targetSeconds: input.targetSeconds ?? null,
    savedToHistory: false,
  })
}

export async function finishPreachingSession(userId: string, id: string, elapsedSeconds: number, savedToHistory = false) {
  await requireOwned('preaching_sessions', id, userId)
  return db().update('preaching_sessions', id, {
    endedAt: new Date(), elapsedSeconds, savedToHistory,
  })
}

// ─── Agenda ──────────────────────────────────────────────────────────────────

export async function listCalendarEvents(
  userId: string,
  filters: { from?: Date; to?: Date } = {},
): Promise<CalendarEventRecord[]> {
  const where: Record<string, unknown> = { userId }
  if (filters.from || filters.to) {
    where.startsAt = {
      ...(filters.from ? { gte: filters.from } : {}),
      ...(filters.to ? { lte: filters.to } : {}),
    }
  }
  return db().findMany('calendar_events', { where, orderBy: { startsAt: 'asc' } })
}

export async function getCalendarEvent(userId: string, id: string): Promise<CalendarEventRecord> {
  return requireOwned('calendar_events', id, userId)
}

export async function createCalendarEvent(
  userId: string,
  input: Partial<CalendarEventRecord> & { title: string; startsAt: Date },
): Promise<CalendarEventRecord> {
  if (input.sermonId) await requireOwned('sermons', input.sermonId, userId)
  return db().create('calendar_events', {
    userId,
    title: input.title.trim(),
    startsAt: input.startsAt,
    endsAt: input.endsAt ?? null,
    location: input.location ?? null,
    church: input.church ?? null,
    address: input.address ?? null,
    responsible: input.responsible ?? null,
    notes: input.notes ?? null,
    sermonId: input.sermonId ?? null,
    status: input.status ?? 'AGENDADO',
    eventType: input.eventType ?? 'CULTO',
  })
}

export async function updateCalendarEvent(
  userId: string,
  id: string,
  input: Partial<CalendarEventRecord>,
): Promise<CalendarEventRecord> {
  await requireOwned('calendar_events', id, userId)
  if (input.sermonId) await requireOwned('sermons', input.sermonId, userId)
  const data: Record<string, unknown> = {}
  for (const key of [
    'title', 'startsAt', 'endsAt', 'location', 'church', 'address', 'responsible',
    'notes', 'sermonId', 'status', 'eventType',
  ] as const) {
    if (input[key] !== undefined) data[key] = input[key]
  }
  return db().update('calendar_events', id, data)
}

export async function deleteCalendarEvent(userId: string, id: string): Promise<void> {
  await requireOwned('calendar_events', id, userId)
  await db().deleteMany('calendar_events', { id, userId })
}

// ─── Bíblia ──────────────────────────────────────────────────────────────────

export async function listBookmarks(userId: string): Promise<BibleBookmarkRecord[]> {
  return db().findMany('bible_bookmarks', { where: { userId }, orderBy: { createdAt: 'desc' } })
}

export async function toggleBookmark(
  userId: string,
  input: { reference: string; book: string; chapter: number; verse: number; translation?: string },
): Promise<{ bookmarked: boolean }> {
  const translation = input.translation ?? 'ARC'
  const existing = await db().findFirst('bible_bookmarks', { userId, reference: input.reference, translation })
  if (existing) {
    await db().deleteMany('bible_bookmarks', { id: existing.id })
    return { bookmarked: false }
  }
  await db().create('bible_bookmarks', {
    userId, reference: input.reference, book: input.book,
    chapter: input.chapter, verse: input.verse, translation,
  })
  return { bookmarked: true }
}

export async function listBibleNotes(userId: string, reference?: string): Promise<BibleNoteRecord[]> {
  return db().findMany('bible_notes', {
    where: { userId, ...(reference ? { reference } : {}) },
    orderBy: { updatedAt: 'desc' },
  })
}

export async function saveBibleNote(
  userId: string,
  input: { reference: string; content: string; sermonId?: string | null },
) {
  if (input.sermonId) await requireOwned('sermons', input.sermonId, userId)
  const existing = await db().findFirst('bible_notes', { userId, reference: input.reference })
  if (existing) return db().update('bible_notes', existing.id, { content: input.content, sermonId: input.sermonId ?? null })
  return db().create('bible_notes', {
    userId, reference: input.reference, content: input.content, sermonId: input.sermonId ?? null,
  })
}

export async function deleteBibleNote(userId: string, id: string): Promise<void> {
  await requireOwned('bible_notes', id, userId)
  await db().deleteMany('bible_notes', { id, userId })
}

// ─── Sincronização e backups ─────────────────────────────────────────────────

export async function enqueueSyncOperation(
  userId: string,
  input: { entityType: string; entityId: string; action: string; payload: unknown; baseVersion?: number },
): Promise<SyncOperationRecord> {
  return db().create('sync_operations', {
    userId,
    entityType: input.entityType,
    entityId: input.entityId,
    action: input.action,
    payload: input.payload,
    baseVersion: input.baseVersion ?? 1,
    status: 'PENDENTE',
    errorMessage: null,
  })
}

export async function listSyncOperations(userId: string, status?: SyncOperationRecord['status']) {
  return db().findMany('sync_operations', {
    where: { userId, ...(status ? { status } : {}) },
    orderBy: { createdAt: 'desc' },
  })
}

export async function createBackupRecord(
  userId: string,
  input: { kind: string; format: string; itemCount: number; sizeBytes: number; checksum: string; storageKey?: string | null },
) {
  const record = await db().create('backup_records', { userId, ...input, storageKey: input.storageKey ?? null })
  await updateSettings(userId, { lastBackupAt: new Date() })
  return record
}

export async function listBackupRecords(userId: string) {
  return db().findMany('backup_records', { where: { userId }, orderBy: { createdAt: 'desc' } })
}

export async function logAudit(userId: string | null, action: string, entityType?: string, entityId?: string, metadata?: unknown) {
  return audit(userId, action, entityType, entityId, metadata)
}

// ─── Dashboard e lixeira ─────────────────────────────────────────────────────

export async function getDashboard(userId: string) {
  const [
    sermons, folders, documents, history, events, recent, favorites,
  ] = await Promise.all([
    listSermons(userId),
    listFolders(userId),
    listDocuments(userId),
    listHistory(userId),
    listCalendarEvents(userId),
    listRecent(userId, 8),
    listFavorites(userId, 'FOLDER'),
  ])
  const favoriteSermons = await db().count('sermons', { userId, deletedAt: null, isFavorite: true })
  return {
    stats: {
      totalSermons: sermons.length,
      totalStudies: sermons.filter((s) => s.sermonType === 'ESTUDO_BIBLICO' || s.category === 'Estudo bíblico').length,
      totalFolders: folders.length,
      totalMinistered: history.length,
      inProgress: sermons.filter((s) => s.status === 'EM_ELABORACAO' || s.status === 'EM_REVISAO').length,
      favoriteSermons,
      totalDocuments: documents.length,
    },
    recent,
    upcomingEvents: events.filter((e) => e.startsAt >= new Date() && e.status !== 'CANCELADO').slice(0, 5),
    favoriteFolders: await Promise.all(
      favorites.map(async (f) => db().findFirst('folders', { id: f.targetId, userId, deletedAt: null })),
    ).then((arr) => arr.filter((f): f is FolderRecord => Boolean(f))),
    lastEdited: sermons[0] ?? null,
    recentHistory: history.slice(0, 5),
  }
}

export interface TrashItem {
  type: 'SERMON' | 'FOLDER' | 'DOCUMENT'
  id: string
  name: string
  deletedAt: Date
  folderName?: string | null
}

export async function listTrash(userId: string): Promise<TrashItem[]> {
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  const sermons = await db().findMany('sermons', { where: { userId, deletedAt: { not: null } } })
  const folders = await db().findMany('folders', { where: { userId, deletedAt: { not: null } } })
  const documents = await db().findMany('documents', { where: { userId, deletedAt: { not: null } } })
  const items: TrashItem[] = [
    ...sermons.filter((s) => s.deletedAt && s.deletedAt >= cutoff).map((s) => ({ type: 'SERMON' as const, id: s.id, name: s.title, deletedAt: s.deletedAt! })),
    ...folders.filter((f) => f.deletedAt && f.deletedAt >= cutoff).map((f) => ({ type: 'FOLDER' as const, id: f.id, name: f.name, deletedAt: f.deletedAt! })),
    ...documents.filter((d) => d.deletedAt && d.deletedAt >= cutoff).map((d) => ({ type: 'DOCUMENT' as const, id: d.id, name: d.name, deletedAt: d.deletedAt! })),
  ]
  return items.sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime())
}

// ─── Pesquisa global ─────────────────────────────────────────────────────────

export interface SearchResult {
  type: 'SERMON' | 'DOCUMENT' | 'FOLDER' | 'HISTORY' | 'EVENT'
  id: string
  title: string
  description: string
  href: string
  score: number
  metadata: Record<string, unknown>
}

export interface SearchFilters {
  status?: string
  sermonType?: string
  bibleBook?: string
  folderId?: string
  tagId?: string
  dateFrom?: Date
  dateTo?: Date
  type?: 'TODOS' | 'SERMON' | 'DOCUMENT' | 'FOLDER'
}

export async function globalSearch(userId: string, query: string, filters: SearchFilters = {}): Promise<SearchResult[]> {
  const q = query.trim()
  const results: SearchResult[] = []
  const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const needle = norm(q)

  const sermonWhere: Record<string, unknown> = { userId, deletedAt: null }
  if (filters.status) sermonWhere.status = filters.status
  if (filters.sermonType) sermonWhere.sermonType = filters.sermonType
  if (filters.bibleBook) sermonWhere.bibleBook = filters.bibleBook
  if (filters.folderId) sermonWhere.folderId = filters.folderId
  if (filters.tagId) {
    const links = await db().findMany('sermon_tags', { where: { tagId: filters.tagId } })
    sermonWhere.id = { in: links.map((l) => l.sermonId) }
  }
  const sermons = q
    ? await db().searchSermons(userId, q, sermonWhere)
    : await db().findMany('sermons', { where: sermonWhere, orderBy: { updatedAt: 'desc' }, take: 100 })
  for (const sermon of sermons) {
    const haystack = norm([
      sermon.title, sermon.subtitle, sermon.mainVerse, ...(sermon.additionalVerses ?? []),
      sermon.theme, sermon.bibleBook, sermon.category, sermon.author, sermon.notes, sermon.plainText,
    ].join(' '))
    const score = needle ? (norm(sermon.title).includes(needle) ? 100 : haystack.includes(needle) ? 50 : 0) : 1
    if (score > 0) {
      results.push({
        type: 'SERMON', id: sermon.id, title: sermon.title,
        description: [sermon.mainVerse, sermon.theme, sermon.status].filter(Boolean).join(' · '),
        href: `/sermon/${sermon.id}`, score,
        metadata: { status: sermon.status, updatedAt: sermon.updatedAt, bibleBook: sermon.bibleBook },
      })
    }
  }

  if (!filters.type || filters.type === 'DOCUMENT') {
    const documents = await db().findMany('documents', { where: { userId, deletedAt: null } })
    for (const doc of documents) {
      const haystack = norm(`${doc.name} ${doc.plainText ?? ''}`)
      if (!needle || haystack.includes(needle)) {
        results.push({
          type: 'DOCUMENT', id: doc.id, title: doc.name,
          description: `${doc.kind} · ${(doc.sizeBytes / 1024).toFixed(0)} KB`,
          href: `/documento/${doc.id}`, score: needle && norm(doc.name).includes(needle) ? 90 : 20,
          metadata: { kind: doc.kind, updatedAt: doc.updatedAt },
        })
      }
    }
  }

  if (!filters.type || filters.type === 'FOLDER') {
    const folders = await db().findMany('folders', { where: { userId, deletedAt: null } })
    for (const folder of folders) {
      if (!needle || norm(folder.name).includes(needle)) {
        results.push({
          type: 'FOLDER', id: folder.id, title: folder.name,
          description: 'Pasta da biblioteca', href: `/biblioteca?pasta=${folder.id}`,
          score: needle ? 70 : 5, metadata: { color: folder.color },
        })
      }
    }
  }

  if (!filters.type && needle) {
    const history = await listHistory(userId, { from: filters.dateFrom, to: filters.dateTo })
    for (const h of history) {
      if (norm(`${h.title} ${h.church ?? ''} ${h.city ?? ''} ${h.event ?? ''}`).includes(needle)) {
        results.push({
          type: 'HISTORY', id: h.id, title: h.title,
          description: `${h.church ?? 'Ministração'} · ${new Date(h.ministeredAt).toLocaleDateString('pt-BR')}`,
          href: '/historico', score: 15, metadata: { ministeredAt: h.ministeredAt },
        })
      }
    }
    const events = await listCalendarEvents(userId, { from: filters.dateFrom, to: filters.dateTo })
    for (const e of events) {
      if (norm(`${e.title} ${e.church ?? ''} ${e.location ?? ''}`).includes(needle)) {
        results.push({
          type: 'EVENT', id: e.id, title: e.title,
          description: `${e.location ?? ''} · ${new Date(e.startsAt).toLocaleDateString('pt-BR')}`.trim(),
          href: '/agenda', score: 10, metadata: { startsAt: e.startsAt },
        })
      }
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 100)
}

export async function getLibraryExport(userId: string) {
  const [
    user, settings, folders, sermons, sermonVersions, templates, documents, tags,
    sermonTags, favorites, history, events, bookmarks, bibleNotes, progress,
  ] = await Promise.all([
    findUserById(userId), getSettings(userId),
    listFolders(userId, { all: true }), listSermons(userId, { includeDeleted: true }),
    db().findMany('sermon_versions', { where: { userId } }),
    db().findMany('sermon_templates', { where: { userId } }),
    listDocuments(userId, { includeDeleted: true }),
    db().findMany('tags', { where: { userId } }),
    db().findMany('sermon_tags', { where: {} }),
    listFavorites(userId), listHistory(userId), listCalendarEvents(userId),
    listBookmarks(userId), listBibleNotes(userId),
    db().findMany('reading_progress', { where: { userId } }),
  ])
  const sermonIds = new Set(sermons.map((s) => s.id))
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    user: user ? { name: user.name, email: user.email, ministerialName: user.ministerialName, church: user.church } : null,
    settings,
    folders, sermons,
    sermonVersions: sermonVersions.filter((v) => sermonIds.has(v.sermonId)),
    templates, documents, tags,
    sermonTags: sermonTags.filter((t) => sermonIds.has(t.sermonId)),
    favorites, history, events, bookmarks, bibleNotes, progress,
  }
}

export async function restoreLibrary(userId: string, payload: unknown): Promise<{ restored: Record<string, number>; skipped: number }> {
  const data = payload as Record<string, unknown>
  if (!data || typeof data !== 'object' || !Array.isArray(data.sermons)) {
    throw new NotFoundError('Arquivo de backup inválido ou incompatível.')
  }
  const restored: Record<string, number> = {}
  let skipped = 0
  const idMap = new Map<string, string>()

  // Aceita tanto as chaves do export (camelCase) quanto nomes das tabelas (snake_case).
  const rowsOf = (...keys: string[]): Array<Record<string, unknown> & { id?: string }> => {
    for (const key of keys) {
      const value = data[key]
      if (Array.isArray(value)) return value as Array<Record<string, unknown> & { id?: string }>
    }
    return []
  }
  const mappedId = (value: unknown): string | null => typeof value === 'string' ? (idMap.get(value) ?? null) : null

  const importPrimary = async (
    collection: 'folders' | 'documents' | 'sermons',
    rows: Array<Record<string, unknown> & { id?: string }>,
    fkFields: string[],
  ) => {
    let count = 0
    for (const row of rows) {
      const oldId = typeof row.id === 'string' ? row.id : ''
      if (!oldId) { skipped++; continue }
      // Se o registro já pertence a este usuário, reaproveita o ID; caso contrário clona com ID novo.
      if (await db().findFirst(collection, { id: oldId, userId })) {
        idMap.set(oldId, oldId)
        skipped++
        continue
      }
      const copy: Record<string, unknown> = { ...row, userId }
      delete copy.id
      let invalid = false
      for (const field of fkFields) {
        if (copy[field] === undefined || copy[field] === null) { copy[field] = null; continue }
        const mapped = mappedId(copy[field])
        if (!mapped) { invalid = true; break }
        copy[field] = mapped
      }
      if (invalid) { skipped++; continue }
      const created = await db().create(collection, copy)
      idMap.set(oldId, String(created.id))
      count++
    }
    restored[collection] = count
  }

  // Pastas primeiro (pais antes de filhos), depois documentos e sermões que referenciam pastas.
  const folders = rowsOf('folders').sort((a, b) => (a.parentId ? 1 : 0) - (b.parentId ? 1 : 0))
  await importPrimary('folders', folders, ['parentId'])
  await importPrimary('documents', rowsOf('documents'), ['folderId'])
  await importPrimary('sermons', rowsOf('sermons'), ['folderId', 'sourceDocumentId'])

  // Tags recebem novos IDs para que sermon_tags aponte para os registros restaurados.
  let tagCount = 0
  for (const row of rowsOf('tags')) {
    const oldId = typeof row.id === 'string' ? row.id : ''
    const name = typeof row.name === 'string' ? row.name.trim() : ''
    if (!oldId || !name) { skipped++; continue }
    const existing = await db().findFirst('tags', { userId, name })
    if (existing) { idMap.set(oldId, existing.id); continue }
    const copy: Record<string, unknown> = { ...row, userId, name }
    delete copy.id
    const created = await db().create('tags', copy)
    idMap.set(oldId, String(created.id))
    tagCount++
  }
  restored.tags = tagCount

  const secondary: Array<[CollectionName, string[], string[]]> = [
    ['sermon_versions', ['sermonVersions', 'sermon_versions'], ['sermonId']],
    ['sermon_templates', ['templates', 'sermon_templates'], []],
    ['sermon_tags', ['sermonTags', 'sermon_tags'], ['sermonId', 'tagId']],
    ['favorites', ['favorites'], ['targetId']],
    ['preaching_history', ['history', 'preaching_history'], ['sermonId', 'documentId']],
    ['calendar_events', ['events', 'calendar_events'], ['sermonId']],
    ['bible_bookmarks', ['bookmarks', 'bible_bookmarks'], []],
    ['bible_notes', ['bibleNotes', 'bible_notes'], ['sermonId']],
    ['reading_progress', ['progress', 'reading_progress'], ['targetId']],
  ]

  for (const [collection, keys, fkFields] of secondary) {
    const rows = rowsOf(...keys)
    let count = 0
    for (const row of rows) {
      const copy: Record<string, unknown> = { ...row, userId }
      delete copy.id
      let invalid = false
      for (const field of fkFields) {
        const value = copy[field]
        if (value === undefined || value === null) { copy[field] = null; continue }
        // Favoritos e progresso de versículos usam targetId textual; só remapeia UUIDs conhecidos.
        if (idMap.has(String(value))) copy[field] = idMap.get(String(value))
        else if (collection === 'favorites' || collection === 'reading_progress') {
          const kind = copy.kind ?? copy.targetType
          if (kind === 'VERSE' || (collection === 'reading_progress' && kind !== 'SERMON' && kind !== 'DOCUMENT')) continue
          invalid = true; break
        } else { invalid = true; break }
      }
      if (invalid) { skipped++; continue }
      const exists = await db().findFirst(collection, copy)
      if (exists) { skipped++; continue }
      await db().create(collection, copy)
      count++
    }
    restored[collection] = count
  }

  await audit(userId, 'backup.restore', 'library', undefined, restored)
  return { restored, skipped }
}
