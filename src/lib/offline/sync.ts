'use client'

import { apiPost, ApiClientError } from '@/lib/client/api'
import { listQueue, updateQueueItem, removeQueueItem, cacheUrls, setOfflineMeta } from './db'

export interface SyncReport {
  synced: number
  conflicts: number
  errors: number
}

/** Envia alterações feitas offline usando versionamento otimista; conflitos são preservados para decisão do usuário. */
export async function syncOfflineQueue(): Promise<SyncReport> {
  const report: SyncReport = { synced: 0, conflicts: 0, errors: 0 }
  if (typeof navigator !== 'undefined' && !navigator.onLine) return report
  const items = (await listQueue()).filter((i) => i.status === 'PENDENTE' || i.status === 'ERRO')
  for (const item of items) {
    const endpoint = item.entityType === 'SERMON' ? 'sermons' : item.entityType === 'FOLDER' ? 'folders' : 'documents'
    try {
      const result = await apiPost<{ conflict?: boolean }>('/api/sync', {
        action: 'aplicar',
        id: item.id,
      })
      if (result.conflict) {
        await updateQueueItem({ ...item, status: 'CONFLITO', errorMessage: 'Versão mais recente no servidor.' })
        report.conflicts++
        continue
      }
      void endpoint
      await removeQueueItem(item.id)
      report.synced++
    } catch (error) {
      const conflict = error instanceof ApiClientError && (error.status === 409 || error.code === 'VERSION_CONFLICT')
      await updateQueueItem({
        ...item,
        status: conflict ? 'CONFLITO' : 'ERRO',
        errorMessage: error instanceof Error ? error.message : 'Falha na sincronização.',
      })
      if (conflict) report.conflicts++
      else report.errors++
    }
  }
  await setOfflineMeta('lastSyncAt', new Date().toISOString())
  return report
}

/** Baixa os recursos necessários para ministrar sem conexão. */
export async function prepareForMinistry(sermonIds: string[]): Promise<number> {
  const urls = [
    '/',
    '/pulpito',
    '/biblia',
    '/bible/almeida-1693.json',
    '/icons/icon-192x192.png',
    '/icons/icon-512x512.png',
    ...sermonIds.map((id) => `/pulpito/${id}`),
  ]
  return cacheUrls(urls)
}
