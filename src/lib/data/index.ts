export type { DataAdapter, QueryOptions, Where, OrderDirection } from './adapter'
import type { DataAdapter } from './adapter'
import { LocalAdapter } from './local-adapter'
import { PrismaAdapter } from './prisma-adapter'

let adapter: DataAdapter | null = null

export function getAdapter(): DataAdapter {
  if (adapter) return adapter
  const driver = process.env.DATA_DRIVER ?? (process.env.DATABASE_URL ? 'prisma' : 'local')
  adapter = driver === 'prisma' ? new PrismaAdapter() : new LocalAdapter()
  return adapter
}

export const DATA_DRIVER = process.env.DATA_DRIVER ?? (process.env.DATABASE_URL ? 'prisma' : 'local')
