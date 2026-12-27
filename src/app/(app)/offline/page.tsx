'use client'

import * as React from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  AlertTriangle, BookOpen, CheckCircle2, CloudOff, Download, HardDrive,
  Loader2, RefreshCw, Trash2, Wifi, WifiOff,
} from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { apiGet, ApiClientError } from '@/lib/client/api'
import { formatDateTime } from '@/lib/utils'
import { useOnlineStatus } from '@/hooks/use-online-status'
import { listCachedSermons, removeCachedSermon, listQueue, removeQueueItem, getOfflineMeta, clearOfflineData, type OfflineQueueItem } from '@/lib/offline/db'
import { prepareForMinistry, syncOfflineQueue } from '@/lib/offline/sync'
import type { SermonRecord, SyncOperationRecord } from '@/lib/types'

const STATUS_LABEL: Record<string, string> = {
  PENDENTE: 'Pendente', SINCRONIZADO: 'Sincronizado', CONFLITO: 'Conflito', ERRO: 'Erro',
}

export default function OfflinePage() {
  const online = useOnlineStatus()
  const [cached, setCached] = React.useState<SermonRecord[]>([])
  const [queue, setQueue] = React.useState<OfflineQueueItem[]>([])
  const [operations, setOperations] = React.useState<SyncOperationRecord[]>([])
  const [lastSyncAt, setLastSyncAt] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [syncing, setSyncing] = React.useState(false)
  const [preparing, setPreparing] = React.useState(false)
  const [confirmClear, setConfirmClear] = React.useState(false)
  const [confirmDiscard, setConfirmDiscard] = React.useState<OfflineQueueItem | null>(null)

  const load = React.useCallback(async () => {
    try {
      const [localSermons, localQueue, meta, serverOps] = await Promise.all([
        listCachedSermons().catch(() => [] as SermonRecord[]),
        listQueue().catch(() => [] as OfflineQueueItem[]),
        getOfflineMeta<string>('lastSyncAt').catch(() => undefined),
        online ? apiGet<{ operations: SyncOperationRecord[] }>('/api/sync').catch(() => ({ operations: [] as SyncOperationRecord[] })) : Promise.resolve({ operations: [] as SyncOperationRecord[] }),
      ])
      setCached(localSermons)
      setQueue(localQueue)
      setLastSyncAt(meta ?? null)
      setOperations(serverOps.operations)
    } finally {
      setLoading(false)
    }
  }, [online])

  React.useEffect(() => {
    void (async () => { await load() })()
  }, [load])

  const runSync = async () => {
    if (!online) { toast.error('Sem conexão para sincronizar.'); return }
    setSyncing(true)
    try {
      const report = await syncOfflineQueue()
      if (report.synced || report.conflicts || report.errors) {
        toast.success(`${report.synced} sincronizado(s), ${report.conflicts} conflito(s), ${report.errors} erro(s).`)
      } else {
        toast.info('Nenhuma alteração pendente na fila local.')
      }
      await load()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao sincronizar.')
    } finally {
      setSyncing(false)
    }
  }

  const prepareOffline = async () => {
    setPreparing(true)
    try {
      const ids = cached.map((s) => s.id)
      const count = await prepareForMinistry(ids)
      toast.success(`${count} recurso(s) armazenado(s) para uso offline.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao preparar recursos offline.')
    } finally {
      setPreparing(false)
    }
  }

  const removeCached = async (id: string) => {
    await removeCachedSermon(id)
    setCached((prev) => prev.filter((s) => s.id !== id))
    toast.success('Sermão removido do cache local.')
  }

  const discardLocal = async () => {
    if (!confirmDiscard) return
    await removeQueueItem(confirmDiscard.id)
    setQueue((prev) => prev.filter((q) => q.id !== confirmDiscard.id))
    setConfirmDiscard(null)
    toast.info('Alteração local descartada; a versão do servidor foi preservada.')
  }

  const clearLocal = async () => {
    await clearOfflineData()
    setConfirmClear(false)
    await load()
    toast.success('Cache, fila e dados locais removidos com segurança.')
  }

  const pendingLocal = queue.filter((q) => q.status !== 'SINCRONIZADO')
  const conflicts = queue.filter((q) => q.status === 'CONFLITO')

  return (
    <div className="mx-auto max-w-[1100px] p-4 sm:p-6 lg:p-8">
      <PageHeader title="Modo offline e sincronização"
        description="Gerencie o que está disponível no dispositivo, a fila de alterações e eventuais conflitos de versão."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={preparing} onClick={prepareOffline}>
              {preparing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Atualizar cache
            </Button>
            <Button className="gold" disabled={!online || syncing} onClick={runSync}>
              {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Sincronizar agora
            </Button>
          </div>
        } />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 card-shadow">
          <div className={cnStatus(online)}>{online ? <Wifi className="h-5 w-5" /> : <WifiOff className="h-5 w-5" />}</div>
          <div><p className="text-xs text-muted-foreground">Conexão</p><p className="text-base font-semibold">{online ? 'Online' : 'Offline'}</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 card-shadow">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-gold/10 dark:text-gold"><BookOpen className="h-5 w-5" /></div>
          <div><p className="text-xs text-muted-foreground">Sermões em cache</p><p className="text-base font-semibold">{cached.length}</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 card-shadow">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-gold/10 dark:text-gold"><CloudOff className="h-5 w-5" /></div>
          <div><p className="text-xs text-muted-foreground">Fila local</p><p className="text-base font-semibold">{pendingLocal.length} pendente(s)</p></div>
        </div>
      </div>

      {!online && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
          <WifiOff className="h-4 w-4 shrink-0" /> Você está offline. Edite normalmente: suas alterações ficam na fila local e serão enviadas quando a conexão voltar.
        </div>
      )}

      {conflicts.length > 0 && (
        <div className="mb-5 rounded-xl border border-red-500/40 bg-red-500/10 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-red-300"><AlertTriangle className="h-4 w-4" /> Conflitos de versão ({conflicts.length})</h2>
          <p className="mt-1 text-xs text-red-700/80 dark:text-red-300/80">O sermão foi alterado em outro dispositivo. Revise a versão mais recente antes de descartar sua alteração local.</p>
          <div className="mt-3 space-y-2">
            {conflicts.map((q) => (
              <div key={q.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/30 bg-background/60 p-3 text-xs">
                <div><span className="font-semibold">{q.entityType}</span> · base v{q.baseVersion} · {new Date(q.createdAt).toLocaleString('pt-BR')}<p className="mt-0.5 text-muted-foreground">{q.errorMessage}</p></div>
                <div className="flex gap-1.5">
                  {q.entityType === 'SERMON' && <Button variant="outline" size="sm" asChild><Link href={`/sermon/${q.entityId}`}>Revisar sermão</Link></Button>}
                  <Button variant="destructive" size="sm" onClick={() => setConfirmDiscard(q)}>Descartar alteração local</Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5 card-shadow">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold"><HardDrive className="h-4 w-4 text-gold" /> Sermões no dispositivo</h2>
            <Badge variant="outline">{cached.length}</Badge>
          </div>
          {loading ? <Skeleton className="h-40 w-full" /> : cached.length === 0 ? (
            <EmptyState icon={BookOpen} title="Nenhum sermão em cache" description="Abra um sermão no Modo Púlpito e use 'Preparar offline' para disponibilizá-lo sem internet." />
          ) : (
            <div className="space-y-2">
              {cached.map((s) => (
                <div key={s.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-xs">
                  <div className="min-w-0 flex-1">
                    <Link href={`/pulpito/${s.id}`} className="truncate font-semibold hover:text-gold">{s.title}</Link>
                    <p className="mt-0.5 text-muted-foreground">Atualizado em {formatDateTime(s.updatedAt)}</p>
                  </div>
                  <Button variant="ghost" size="icon-sm" onClick={() => removeCached(s.id)} title="Remover do cache" aria-label="Remover do cache"><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="space-y-5">
          <section className="rounded-xl border border-border bg-card p-5 card-shadow">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-semibold"><RefreshCw className="h-4 w-4 text-gold" /> Fila de sincronização</h2>
              <span className="text-xs text-muted-foreground">{lastSyncAt ? `Última: ${formatDateTime(lastSyncAt)}` : 'Ainda não sincronizada'}</span>
            </div>
            {loading ? <Skeleton className="h-24 w-full" /> : queue.length === 0 ? (
              <p className="flex items-center gap-2 py-4 text-xs text-muted-foreground"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Tudo em dia: nenhuma alteração aguardando envio.</p>
            ) : (
              <div className="space-y-2">
                {queue.map((q) => (
                  <div key={q.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs">
                    <div className="min-w-0"><p className="truncate font-medium">{q.entityType} · {q.action}</p><p className="text-muted-foreground">{new Date(q.createdAt).toLocaleString('pt-BR')}</p></div>
                    <Badge variant={q.status === 'CONFLITO' || q.status === 'ERRO' ? 'destructive' : 'gold'}>{STATUS_LABEL[q.status]}</Badge>
                  </div>
                ))}
              </div>
            )}
          </section>

          {operations.length > 0 && (
            <section className="rounded-xl border border-border bg-card p-5 card-shadow">
              <h2 className="mb-3 text-sm font-semibold">Operações registradas no servidor</h2>
              <div className="space-y-1.5">
                {operations.slice(0, 8).map((op) => (
                  <div key={op.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs">
                    <span className="truncate">{op.entityType} · {op.action}</span>
                    <Badge variant="outline">{STATUS_LABEL[op.status] ?? op.status}</Badge>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-xl border border-border bg-card p-5 card-shadow">
            <h2 className="text-sm font-semibold">Limpeza segura</h2>
            <p className="mt-1 text-xs text-muted-foreground">Remove sermões em cache, fila local e cache do Service Worker deste dispositivo. Seus dados no servidor permanecem intactos.</p>
            <Button variant="destructive" size="sm" className="mt-3" onClick={() => setConfirmClear(true)}><Trash2 className="h-3.5 w-3.5" /> Limpar dados locais</Button>
          </section>
        </div>
      </div>

      <ConfirmDialog open={Boolean(confirmDiscard)} onOpenChange={(o) => !o && setConfirmDiscard(null)}
        title="Descartar alteração local?" description="Sua versão offline deste item será descartada e a versão do servidor será mantida."
        confirmLabel="Descartar" destructive onConfirm={discardLocal} />

      <ConfirmDialog open={confirmClear} onOpenChange={setConfirmClear}
        title="Limpar todos os dados locais?" description="Sermões em cache e alterações pendentes neste dispositivo serão apagados."
        confirmLabel="Limpar" destructive onConfirm={clearLocal} />
    </div>
  )
}

function cnStatus(online: boolean): string {
  return `flex h-10 w-10 items-center justify-center rounded-lg ${online ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'}`
}
