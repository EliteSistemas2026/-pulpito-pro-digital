'use client'

import { openDB, type IDBPDatabase } from 'idb'
import type { SermonRecord, FolderRecord, SyncStatus } from '@/lib/types'

const DB_NAME = 'pulpito-pro-offline'
const DB_VERSION = 1

export interface OfflineQueueItem {
  id: string
  entityType: 'SERMON' | 'FOLDER' | 'DOCUMENT'
  entityId: string
  action: string
  payload: unknown
  baseVersion: number
  status: SyncStatus
  errorMessage?: string
  createdAt: number
}

let dbPromise: Promise<IDBPDatabase> | null = null

function getDb(): Promise<IDBPDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB indisponível neste navegador.'))
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('sermons')) db.createObjectStore('sermons', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('folders')) db.createObjectStore('folders', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('documents')) db.createObjectStore('documents', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta')
      },
    })
  }
  return dbPromise
}

export async function cacheSermon(sermon: SermonRecord): Promise<void> {
  const db = await getDb()
  await db.put('sermons', { ...sermon, cachedAt: Date.now() })
}
export async function getCachedSermon(id: string): Promise<(SermonRecord & { cachedAt?: number }) | undefined> {
  return (await getDb()).get('sermons', id)
}
export async function listCachedSermons(): Promise<Array<SermonRecord & { cachedAt?: number }>> {
  return (await getDb()).getAll('sermons')
}
export async function removeCachedSermon(id: string): Promise<void> {
  await (await getDb()).delete('sermons', id)
}
export async function cacheFolders(folders: FolderRecord[]): Promise<void> {
  const db = await getDb()
  const tx = db.transaction('folders', 'readwrite')
  for (const folder of folders) await tx.store.put(folder)
  await tx.done
}
export async function listCachedFolders(): Promise<FolderRecord[]> {
  return (await getDb()).getAll('folders')
}

export async function enqueueOperation(item: Omit<OfflineQueueItem, 'id' | 'createdAt' | 'status'>): Promise<OfflineQueueItem> {
  const record: OfflineQueueItem = {
    ...item,
    id: crypto.randomUUID(),
    status: 'PENDENTE',
    createdAt: Date.now(),
  }
  await (await getDb()).put('queue', record)
  return record
}
export async function listQueue(): Promise<OfflineQueueItem[]> {
  return (await getDb()).getAll('queue')
}
export async function updateQueueItem(item: OfflineQueueItem): Promise<void> {
  await (await getDb()).put('queue', item)
}
export async function removeQueueItem(id: string): Promise<void> {
  await (await getDb()).delete('queue', id)
}

export async function setOfflineMeta<T>(key: string, value: T): Promise<void> {
  await (await getDb()).put('meta', value, key)
}
export async function getOfflineMeta<T>(key: string): Promise<T | undefined> {
  return (await getDb()).get('meta', key)
}

/** Remove todos os dados locais de um usuário (usado no logout por segurança). */
export async function clearOfflineData(): Promise<void> {
  const db = await getDb()
  for (const store of ['sermons', 'folders', 'documents', 'queue', 'meta']) {
    await db.clear(store as 'sermons')
  }
  if ('caches' in window) {
    await caches.delete('pulpito-offline-v1').catch(() => undefined)
  }
}

export async function cacheUrls(urls: string[]): Promise<number> {
  if (!('caches' in window)) return 0
  const cache = await caches.open('pulpito-offline-v1')
  let count = 0
  await Promise.allSettled(urls.map(async (url) => {
    const response = await fetch(url, { credentials: 'same-origin' })
    if (response.ok) {
      await cache.put(url, response)
      count++
    }
  }))
  return count
}
