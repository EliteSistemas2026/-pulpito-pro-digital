import { PrismaClient } from '@prisma/client'
import type { CollectionMap, CollectionName, SermonRecord } from '@/lib/types'
import type { DataAdapter, QueryOptions, Where } from './adapter'

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
})

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

const DELEGATES: Record<CollectionName, string> = {
  users: 'user',
  accounts: 'account',
  sessions: 'session',
  verification_tokens: 'verificationToken',
  user_settings: 'userSettings',
  folders: 'folder',
  sermons: 'sermon',
  sermon_versions: 'sermonVersion',
  sermon_templates: 'sermonTemplate',
  documents: 'document',
  document_annotations: 'documentAnnotation',
  tags: 'tag',
  sermon_tags: 'sermonTag',
  favorites: 'favorite',
  preaching_history: 'preachingHistory',
  preaching_sessions: 'preachingSession',
  calendar_events: 'calendarEvent',
  bible_bookmarks: 'bibleBookmark',
  bible_notes: 'bibleNote',
  reading_progress: 'readingProgress',
  sync_operations: 'syncOperation',
  backup_records: 'backupRecord',
  audit_logs: 'auditLog',
}

type Delegate = {
  findMany: (args?: Record<string, unknown>) => Promise<unknown[]>
  findFirst: (args?: Record<string, unknown>) => Promise<unknown>
  create: (args: Record<string, unknown>) => Promise<unknown>
  update: (args: Record<string, unknown>) => Promise<unknown>
  updateMany: (args: Record<string, unknown>) => Promise<{ count: number }>
  deleteMany: (args?: Record<string, unknown>) => Promise<{ count: number }>
  count: (args?: Record<string, unknown>) => Promise<number>
}

function delegate<K extends CollectionName>(collection: K): Delegate {
  return (prisma as unknown as Record<string, Delegate>)[DELEGATES[collection]]
}

function normalizeWhere(where?: Where): Where | undefined {
  if (!where) return undefined
  const out: Where = {}
  for (const [key, value] of Object.entries(where)) {
    if (value === undefined) continue
    if (value && typeof value === 'object' && !(value instanceof Date) && !Array.isArray(value)) {
      const ops = value as Record<string, unknown>
      if ('contains' in ops && !('mode' in ops)) out[key] = { ...ops, mode: 'insensitive' }
      else out[key] = ops
    } else {
      out[key] = value
    }
  }
  return out
}

export class PrismaAdapter implements DataAdapter {
  readonly driver = 'prisma' as const

  async findMany<K extends CollectionName>(collection: K, options: QueryOptions = {}): Promise<CollectionMap[K][]> {
    const args: Record<string, unknown> = {}
    const where = normalizeWhere(options.where)
    if (where && Object.keys(where).length > 0) args.where = where
    if (options.orderBy) args.orderBy = options.orderBy
    if (options.skip !== undefined) args.skip = options.skip
    if (options.take !== undefined) args.take = options.take
    return (await delegate(collection).findMany(args)) as CollectionMap[K][]
  }

  async findFirst<K extends CollectionName>(collection: K, where?: Where): Promise<CollectionMap[K] | null> {
    const normalized = normalizeWhere(where)
    return (await delegate(collection).findFirst({
      where: normalized && Object.keys(normalized).length > 0 ? normalized : undefined,
    })) as CollectionMap[K] | null
  }

  async create<K extends CollectionName>(collection: K, data: Record<string, unknown>): Promise<CollectionMap[K]> {
    const clean: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) clean[key] = value
    }
    return (await delegate(collection).create({ data: clean })) as CollectionMap[K]
  }

  async update<K extends CollectionName>(collection: K, id: string, data: Record<string, unknown>): Promise<CollectionMap[K]> {
    return (await delegate(collection).update({ where: { id }, data })) as CollectionMap[K]
  }

  async updateMany<K extends CollectionName>(collection: K, where: Where, data: Record<string, unknown>): Promise<number> {
    const result = await delegate(collection).updateMany({ where: normalizeWhere(where) ?? {}, data })
    return result.count
  }

  async deleteMany<K extends CollectionName>(collection: K, where: Where): Promise<number> {
    const result = await delegate(collection).deleteMany({ where: normalizeWhere(where) ?? {} })
    return result.count
  }

  async count<K extends CollectionName>(collection: K, where?: Where): Promise<number> {
    const normalized = normalizeWhere(where)
    return delegate(collection).count({ where: normalized && Object.keys(normalized).length > 0 ? normalized : undefined })
  }

  async searchSermons(userId: string, query: string, where?: Where): Promise<SermonRecord[]> {
    const hits = await prisma.$queryRaw<Array<{ id: string; rank: number }>>`
      SELECT "id", ts_rank("search_vector", websearch_to_tsquery('portuguese', unaccent('unaccent', ${query}))) AS rank
      FROM "Sermon"
      WHERE "userId" = ${userId}::uuid
        AND "deletedAt" IS NULL
        AND "search_vector" @@ websearch_to_tsquery('portuguese', unaccent('unaccent', ${query}))
      ORDER BY rank DESC
      LIMIT 200
    `
    if (hits.length === 0) return []
    const rows = await this.findMany('sermons', {
      where: { ...where, id: { in: hits.map((h) => h.id) } },
    })
    const rank = new Map(hits.map((h) => [h.id, h.rank]))
    return rows.sort((a, b) => (rank.get(b.id) ?? 0) - (rank.get(a.id) ?? 0))
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    return prisma.$transaction(fn)
  }
}
