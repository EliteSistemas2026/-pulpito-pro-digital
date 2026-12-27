'use client'

import * as React from 'react'
import { toast } from 'sonner'
import { FileText, Folder, Info, RotateCcw, Trash2 } from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { apiGet, apiPost, ApiClientError } from '@/lib/client/api'
import { formatDateTime } from '@/lib/utils'
import type { TrashItem } from '@/lib/repositories/life'

const TYPE_LABEL: Record<TrashItem['type'], string> = { SERMON: 'Sermão', FOLDER: 'Pasta', DOCUMENT: 'Documento' }
const TYPE_ICON = { SERMON: FileText, FOLDER: Folder, DOCUMENT: FileText }

export default function TrashPage() {
  const [items, setItems] = React.useState<TrashItem[]>([])
  const [loading, setLoading] = React.useState(true)
  const [busy, setBusy] = React.useState<string | null>(null)
  const [confirmEmpty, setConfirmEmpty] = React.useState(false)
  const [confirmPermanent, setConfirmPermanent] = React.useState<TrashItem | null>(null)

  const load = React.useCallback(async () => {
    try {
      const { items: list } = await apiGet<{ items: TrashItem[] }>('/api/trash')
      setItems(list)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao carregar a lixeira.')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void (async () => { await load() })()
  }, [load])

  const act = async (action: string, item?: TrashItem) => {
    setBusy(item?.id ?? action)
    try {
      const res = await apiPost<{ message: string }>('/api/trash', {
        action,
        type: item?.type,
        id: item?.id,
      })
      toast.success(res.message)
      setConfirmEmpty(false)
      setConfirmPermanent(null)
      await load()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível concluir a operação.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-[1000px] p-4 sm:p-6 lg:p-8">
      <PageHeader title="Lixeira" description="Itens excluídos ficam disponíveis por 30 dias antes da remoção definitiva."
        actions={items.length > 0 && <Button variant="destructive" onClick={() => setConfirmEmpty(true)}><Trash2 className="h-4 w-4" /> Esvaziar lixeira</Button>} />

      <div className="mb-5 flex items-center gap-2 rounded-xl border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        <Info className="h-4 w-4 shrink-0 text-gold" /> A restauração devolve o item à sua pasta original, desde que ela ainda exista.
      </div>

      {loading ? (
        <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState icon={Trash2} title="Lixeira vazia" description="Nenhum item excluído recentemente." />
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const Icon = TYPE_ICON[item.type]
            return (
              <div key={`${item.type}-${item.id}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 card-shadow">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><Icon className="h-4 w-4" /></div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Excluído em {formatDateTime(item.deletedAt)}</p>
                </div>
                <Badge variant="outline">{TYPE_LABEL[item.type]}</Badge>
                <div className="flex gap-1.5">
                  <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => act('restaurar', item)}>
                    <RotateCcw className="h-3.5 w-3.5" /> Restaurar
                  </Button>
                  <Button variant="ghost" size="icon-sm" disabled={busy !== null} onClick={() => setConfirmPermanent(item)} title="Excluir definitivamente" aria-label="Excluir definitivamente">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <ConfirmDialog open={Boolean(confirmPermanent)} onOpenChange={(o) => !o && setConfirmPermanent(null)}
        title="Excluir definitivamente?" description={`${confirmPermanent?.name ?? ''} será removido sem possibilidade de recuperação.`}
        confirmLabel="Excluir definitivamente" destructive onConfirm={() => { if (confirmPermanent) void act('excluir-definitivo', confirmPermanent) }} />

      <ConfirmDialog open={confirmEmpty} onOpenChange={setConfirmEmpty}
        title="Esvaziar a lixeira?" description={`Todos os ${items.length} item(ns) serão removidos definitivamente.`}
        confirmLabel="Esvaziar" destructive onConfirm={() => void act('esvaziar')} />
    </div>
  )
}
