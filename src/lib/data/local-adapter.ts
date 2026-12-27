import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { CollectionMap, CollectionName } from '@/lib/types'
import { newId, type DataAdapter, type QueryOptions, type Where } from './adapter'

const DATA_DIR = path.join(process.cwd(), '.data')
const DATA_FILE = path.join(DATA_DIR, 'pulpito.json')

const DATE_FIELDS: Record<CollectionName, string[]> = {
  users: ['emailVerified', 'lockedUntil', 'createdAt', 'updatedAt'],
  accounts: [],
  sessions: ['expires'],
  verification_tokens: ['expires'],
  user_settings: ['lastBackupAt', 'createdAt', 'updatedAt'],
  folders: ['deletedAt', 'createdAt', 'updatedAt'],
  sermons: ['deletedAt', 'lastMinisteredAt', 'createdAt', 'updatedAt'],
  sermon_versions: ['createdAt'],
  sermon_templates: ['createdAt', 'updatedAt'],
  documents: ['deletedAt', 'createdAt', 'updatedAt'],
  document_annotations: ['createdAt', 'updatedAt'],
  tags: ['createdAt', 'updatedAt'],
  sermon_tags: [],
  favorites: ['createdAt'],
  preaching_history: ['ministeredAt', 'createdAt', 'updatedAt'],
  preaching_sessions: ['startedAt', 'endedAt', 'createdAt'],
  calendar_events: ['startsAt', 'endsAt', 'createdAt', 'updatedAt'],
  bible_bookmarks: ['createdAt'],
  bible_notes: ['createdAt', 'updatedAt'],
  reading_progress: ['lastAccessedAt', 'updatedAt'],
  sync_operations: ['createdAt', 'updatedAt'],
  backup_records: ['createdAt'],
  audit_logs: ['createdAt'],
}

const COLLECTIONS: CollectionName[] = [
  'users', 'accounts', 'sessions', 'verification_tokens', 'user_settings',
  'folders', 'sermons', 'sermon_versions', 'sermon_templates', 'documents',
  'document_annotations', 'tags', 'sermon_tags', 'favorites', 'preaching_history',
  'preaching_sessions', 'calendar_events', 'bible_bookmarks', 'bible_notes',
  'reading_progress', 'sync_operations', 'backup_records', 'audit_logs',
]

type DbShape = Record<CollectionName, Record<string, unknown>[]>

function emptyDb(): DbShape {
  const db = {} as DbShape
  for (const name of COLLECTIONS) db[name] = []
  return db
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function revive<K extends CollectionName>(collection: K, record: Record<string, unknown>): CollectionMap[K] {
  const out = { ...record }
  for (const field of DATE_FIELDS[collection]) {
    if (typeof out[field] === 'string') out[field] = new Date(out[field] as string)
  }
  return out as unknown as CollectionMap[K]
}

function comparable(value: unknown): string | number | boolean | null {
  if (value instanceof Date) return value.toISOString()
  if (value === null || value === undefined) return null
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value
  return JSON.stringify(value)
}

function matchValue(actual: unknown, expected: unknown): boolean {
  if (expected === undefined) return true
  if (expected === null) return actual === null || actual === undefined
  if (expected && typeof expected === 'object' && !(expected instanceof Date) && !Array.isArray(expected)) {
    const ops = expected as Record<string, unknown>
    const hasOp = Object.keys(ops).some((k) => ['equals', 'in', 'not', 'contains', 'startsWith', 'endsWith', 'gte', 'lte', 'gt', 'lt', 'isNull', 'some', 'every', 'mode'].includes(k))
    if (hasOp) {
      for (const [op, val] of Object.entries(ops)) {
        switch (op) {
          case 'equals': if (!matchValue(actual, val)) return false; break
          case 'in': if (!Array.isArray(val) || !val.some((v) => matchValue(actual, v))) return false; break
          case 'not': if (matchValue(actual, val)) return false; break
          case 'contains': {
            const a = comparable(actual)
            if (typeof a !== 'string' || !normalize(a).includes(normalize(String(val)))) return false
            break
          }
          case 'startsWith': {
            const a = comparable(actual)
            if (typeof a !== 'string' || !normalize(a).startsWith(normalize(String(val)))) return false
            break
          }
          case 'endsWith': {
            const a = comparable(actual)
            if (typeof a !== 'string' || !normalize(a).endsWith(normalize(String(val)))) return false
            break
          }
          case 'gte': if (comparable(actual) === null || (comparable(actual) as number) < (comparable(val) as number)) return false; break
          case 'lte': if (comparable(actual) === null || (comparable(actual) as number) > (comparable(val) as number)) return false; break
          case 'gt': if (comparable(actual) === null || (comparable(actual) as number) <= (comparable(val) as number)) return false; break
          case 'lt': if (comparable(actual) === null || (comparable(actual) as number) >= (comparable(val) as number)) return false; break
          case 'isNull': if ((actual === null || actual === undefined) !== Boolean(val)) return false; break
          case 'some': if (!Array.isArray(actual) || !actual.some((item) => matchValue(item, val))) return false; break
          case 'every': if (!Array.isArray(actual) || !actual.every((item) => matchValue(item, val))) return false; break
          case 'mode': break
          default: break
        }
      }
      return true
    }
    // Relação aninhada (ex.: { tags: { some: { tagId: ... } } }) é resolvida no repositório.
    return true
  }
  const a = comparable(actual)
  const e = comparable(expected)
  if (typeof a === 'string' && typeof e === 'string') return normalize(a) === normalize(e)
  return a === e
}

function matches(record: Record<string, unknown>, where?: Where): boolean {
  if (!where) return true
  for (const [key, expected] of Object.entries(where)) {
    if (key === 'AND') {
      if (!Array.isArray(expected) || !expected.every((w) => matches(record, w as Where))) return false
      continue
    }
    if (key === 'OR') {
      if (!Array.isArray(expected) || !expected.some((w) => matches(record, w as Where))) return false
      continue
    }
    if (key === 'NOT') {
      if (matches(record, expected as Where)) return false
      continue
    }
    if (!matchValue(record[key], expected)) return false
  }
  return true
}

function sortRecords(rows: Record<string, unknown>[], orderBy?: QueryOptions['orderBy']): Record<string, unknown>[] {
  if (!orderBy) return rows
  const orders = Array.isArray(orderBy) ? orderBy : [orderBy]
  return [...rows].sort((a, b) => {
    for (const order of orders) {
      for (const [field, dir] of Object.entries(order)) {
        const av = comparable(a[field])
        const bv = comparable(b[field])
        if (av === bv) continue
        if (av === null) return 1
        if (bv === null) return -1
        const cmp = typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv), 'pt-BR', { numeric: true, sensitivity: 'base' })
        return dir === 'desc' ? -cmp : cmp
      }
    }
    return 0
  })
}

function applyData(record: Record<string, unknown>, data: Record<string, unknown>): Record<string, unknown> {
  const out = { ...record }
  for (const [key, value] of Object.entries(data)) {
    if (value && typeof value === 'object' && !(value instanceof Date) && !Array.isArray(value) && 'increment' in value) {
      out[key] = Number(out[key] ?? 0) + Number((value as { increment: number }).increment)
    } else {
      out[key] = value
    }
  }
  return out
}

function recordKey(collection: CollectionName, record: Record<string, unknown>): string {
  if (collection === 'verification_tokens') return `${String(record.identifier)}:${String(record.token)}`
  if (collection === 'sermon_tags') return `${String(record.sermonId)}:${String(record.tagId)}`
  return String(record.id)
}

export class LocalAdapter implements DataAdapter {
  readonly driver = 'local' as const
  private cache: DbShape | null = null
  private writeChain: Promise<void> = Promise.resolve()

  private async load(): Promise<DbShape> {
    if (this.cache) return this.cache
    try {
      const raw = await fs.readFile(DATA_FILE, 'utf8')
      const parsed = JSON.parse(raw) as Partial<DbShape>
      const db = emptyDb()
      for (const name of COLLECTIONS) {
        if (Array.isArray(parsed[name])) db[name] = parsed[name]!
      }
      this.cache = db
      return db
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        this.cache = emptyDb()
        return this.cache
      }
      throw error
    }
  }

  private async persist(): Promise<void> {
    const db = await this.load()
    this.writeChain = this.writeChain.then(async () => {
      await fs.mkdir(DATA_DIR, { recursive: true })
      const tmp = `${DATA_FILE}.${process.pid}.tmp`
      await fs.writeFile(tmp, JSON.stringify(db, null, 0), 'utf8')
      await fs.rename(tmp, DATA_FILE)
    })
    await this.writeChain
  }

  private table<K extends CollectionName>(collection: K, db: DbShape): Record<string, unknown>[] {
    return db[collection] as Record<string, unknown>[]
  }

  async findMany<K extends CollectionName>(collection: K, options: QueryOptions = {}): Promise<CollectionMap[K][]> {
    const db = await this.load()
    let rows = this.table(collection, db).filter((row) => matches(row, options.where))
    rows = sortRecords(rows, options.orderBy)
    const skip = options.skip ?? 0
    const take = options.take
    return rows.slice(skip, take === undefined ? undefined : skip + take).map((r) => revive(collection, r))
  }

  async findFirst<K extends CollectionName>(collection: K, where?: Where): Promise<CollectionMap[K] | null> {
    const rows = await this.findMany(collection, { where, take: 1 })
    return rows[0] ?? null
  }

  async create<K extends CollectionName>(collection: K, data: Record<string, unknown>): Promise<CollectionMap[K]> {
    const db = await this.load()
    const nowIso = new Date().toISOString()
    const record: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) record[key] = value
    }
    if (collection !== 'sermon_tags' && collection !== 'verification_tokens' && !record.id) {
      record.id = newId()
    }
    if (!record.createdAt && DATE_FIELDS[collection].includes('createdAt')) record.createdAt = nowIso
    if (!record.updatedAt && DATE_FIELDS[collection].includes('updatedAt')) record.updatedAt = nowIso
    const rows = this.table(collection, db)
    const idx = rows.findIndex((r) => recordKey(collection, r) === recordKey(collection, record))
    if (idx >= 0) rows[idx] = record
    else rows.push(record)
    await this.persist()
    return revive(collection, record)
  }

  async update<K extends CollectionName>(collection: K, id: string, data: Record<string, unknown>): Promise<CollectionMap[K]> {
    const db = await this.load()
    const rows = this.table(collection, db)
    const idx = rows.findIndex((r) => String(r.id) === id)
    if (idx < 0) throw new Error(`Registro não encontrado em ${collection}`)
    const updated = applyData(rows[idx], {
      ...data,
      ...(DATE_FIELDS[collection].includes('updatedAt') ? { updatedAt: new Date().toISOString() } : {}),
    })
    rows[idx] = updated
    await this.persist()
    return revive(collection, updated)
  }

  async updateMany<K extends CollectionName>(collection: K, where: Where, data: Record<string, unknown>): Promise<number> {
    const db = await this.load()
    const rows = this.table(collection, db)
    let count = 0
    for (let i = 0; i < rows.length; i++) {
      if (matches(rows[i], where)) {
        rows[i] = applyData(rows[i], {
          ...data,
          ...(DATE_FIELDS[collection].includes('updatedAt') ? { updatedAt: new Date().toISOString() } : {}),
        })
        count++
      }
    }
    if (count > 0) await this.persist()
    return count
  }

  async deleteMany<K extends CollectionName>(collection: K, where: Where): Promise<number> {
    const db = await this.load()
    const rows = this.table(collection, db)
    const kept = rows.filter((r) => !matches(r, where))
    const removed = rows.length - kept.length
    if (removed > 0) {
      ;(db as unknown as Record<string, unknown[]>)[collection] = kept
      await this.persist()
    }
    return removed
  }

  async count<K extends CollectionName>(collection: K, where?: Where): Promise<number> {
    const db = await this.load()
    return this.table(collection, db).filter((r) => matches(r, where)).length
  }

  async searchSermons(userId: string, query: string, where?: Where): Promise<CollectionMap['sermons'][]> {
    const tokens = normalize(query).split(/\s+/).filter((t) => t.length > 1)
    if (tokens.length === 0) return this.findMany('sermons', { where: { userId, ...where }, orderBy: { updatedAt: 'desc' } })
    const rows = await this.findMany('sermons', { where: { userId, ...where } })
    const scored = rows
      .map((row) => {
        const haystack = normalize([
          row.title, row.subtitle, row.mainVerse, ...(row.additionalVerses ?? []),
          row.theme, row.bibleBook, row.category, row.author, row.notes, row.plainText,
        ].filter(Boolean).join(' '))
        const score = tokens.reduce((sum, token) => {
          const titleScore = normalize(row.title).includes(token) ? 10 : 0
          const verseScore = normalize(row.mainVerse ?? '').includes(token) ? 5 : 0
          const textScore = haystack.includes(token) ? 1 : 0
          return sum + titleScore + verseScore + textScore
        }, 0)
        return { row, score }
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || b.row.updatedAt.getTime() - a.row.updatedAt.getTime())
    return scored.map((item) => item.row)
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    return fn()
  }
}
