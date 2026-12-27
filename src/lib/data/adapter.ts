import type { CollectionMap, CollectionName } from '@/lib/types'

export type OrderDirection = 'asc' | 'desc'
export type Where = Record<string, unknown>

export interface QueryOptions {
  where?: Where
  orderBy?: Record<string, OrderDirection> | Array<Record<string, OrderDirection>>
  take?: number
  skip?: number
}

export interface DataAdapter {
  readonly driver: 'prisma' | 'local'
  findMany<K extends CollectionName>(collection: K, options?: QueryOptions): Promise<CollectionMap[K][]>
  findFirst<K extends CollectionName>(collection: K, where?: Where): Promise<CollectionMap[K] | null>
  create<K extends CollectionName>(collection: K, data: Record<string, unknown>): Promise<CollectionMap[K]>
  update<K extends CollectionName>(collection: K, id: string, data: Record<string, unknown>): Promise<CollectionMap[K]>
  updateMany<K extends CollectionName>(collection: K, where: Where, data: Record<string, unknown>): Promise<number>
  deleteMany<K extends CollectionName>(collection: K, where: Where): Promise<number>
  count<K extends CollectionName>(collection: K, where?: Where): Promise<number>
  /** Busca textual completa em português (PostgreSQL FTS no driver Prisma). */
  searchSermons(userId: string, query: string, where?: Where): Promise<CollectionMap['sermons'][]>
  /** Executa uma transação de operações no driver local; no Prisma usa $transaction. */
  transaction<T>(fn: () => Promise<T>): Promise<T>
}

export function now(): Date {
  return new Date()
}

export function newId(): string {
  return crypto.randomUUID()
}
