'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  ArrowRight, BookOpen, Clock, CloudOff, Loader2, MonitorPlay,
  Search, Sparkles, WifiOff,
} from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { StatusBadge } from '@/components/status-badge'
import { apiGet, ApiClientError } from '@/lib/client/api'
import { relativeDate } from '@/lib/utils'
import { countWords, readingMinutes } from '@/lib/documents/tiptap-utils'
import { listCachedSermons, cacheSermon } from '@/lib/offline/db'
import { prepareForMinistry } from '@/lib/offline/sync'
import { useOnlineStatus } from '@/hooks/use-online-status'
import type { SermonRecord } from '@/lib/types'

export default function PulpitIndexPage() {
  const router = useRouter()
  const online = useOnlineStatus()
  const [sermons, setSermons] = React.useState<SermonRecord[]>([])
  const [cachedIds, setCachedIds] = React.useState<Set<string>>(new Set())
  const [loading, setLoading] = React.useState(true)
  const [query, setQuery] = React.useState('')
  const [filter, setFilter] = React.useState('todos')
  const [preparing, setPreparing] = React.useState(false)

  const load = React.useCallback(async () => {
    try {
      const [result, cached] = await Promise.all([
        online
          ? apiGet<{ sermons: SermonRecord[] }>('/api/sermons?limite=200')
          : Promise.resolve({ sermons: [] as SermonRecord[] }),
        listCachedSermons().catch(() => [] as SermonRecord[]),
      ])
      const list = result.sermons.length ? result.sermons : cached
      setSermons(list)
      setCachedIds(new Set(cached.map((s) => s.id)))
      if (online) await Promise.allSettled(result.sermons.map((s) => cacheSermon(s)))
    } catch (error) {
      const cached = await listCachedSermons().catch(() => [])
      if (cached.length) {
        setSermons(cached)
        setCachedIds(new Set(cached.map((s) => s.id)))
      } else toast.error(error instanceof ApiClientError ? error.message : 'Falha ao carregar sermões.')
    } finally {
      setLoading(false)
    }
  }, [online])

  React.useEffect(() => {
    void (async () => { await load() })()
  }, [load])

  const visible = React.useMemo(() => {
    const q = query.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    return sermons
      .filter((s) => !s.isArchived)
      .filter((s) => filter === 'todos' || (filter === 'prontos' ? s.status === 'PRONTO' || s.status === 'MINISTRADO' : cachedIds.has(s.id)))
      .filter((s) => !q || [s.title, s.mainVerse, s.theme, s.plainText].some((v) =>
        (v ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q)))
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      })
  }, [sermons, query, filter, cachedIds])

  const prepareAll = async () => {
    setPreparing(true)
    try {
      const count = await prepareForMinistry(visible.slice(0, 20).map((s) => s.id))
      await Promise.allSettled(visible.slice(0, 20).map((s) => cacheSermon(s)))
      await load()
      toast.success(`${count} recurso(s) preparado(s) para ministração offline.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível preparar os sermões.')
    } finally {
      setPreparing(false)
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Modo Púlpito"
        description="Apresente sua mensagem em tela cheia com timer, teleprompter, índice e suporte offline."
        actions={
          <Button variant="outline" onClick={prepareAll} disabled={preparing || !visible.length}>
            {preparing ? <Loader2 className="h-4 w-4 animate-spin" /> : <WifiOff className="h-4 w-4" />}
            Preparar offline
          </Button>
        }
      />

      {!online && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
          <CloudOff className="h-4 w-4 shrink-0" />
          Você está offline. Os sermões armazenados no dispositivo estão prontos para apresentação.
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar sermão para apresentar..." />
        </div>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os sermões</SelectItem>
            <SelectItem value="prontos">Prontos /ministrados</SelectItem>
            <SelectItem value="offline">Disponíveis offline</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-xl" />)}</div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={MonitorPlay}
          title="Nenhum sermão disponível"
          description="Crie uma mensagem ou prepare seus sermões para uso offline antes de ministrar."
          action={<Button className="gold" asChild><Link href="/sermons/novo"><Sparkles className="h-4 w-4" /> Novo sermão</Link></Button>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((sermon) => {
            const words = countWords(sermon.plainText)
            const minutes = Math.max(1, readingMinutes(sermon.plainText))
            const isCached = cachedIds.has(sermon.id)
            return (
              <div key={sermon.id} className="flex flex-col rounded-xl border border-border bg-card p-5 card-shadow transition-all hover:border-gold/60">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-gold/10 dark:text-gold">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isCached && <Badge variant="gold" className="gap-1"><CloudOff className="h-3 w-3" /> Offline</Badge>}
                    <StatusBadge status={sermon.status} />
                  </div>
                </div>
                <h2 className="mt-3 text-base font-semibold">{sermon.title}</h2>
                {sermon.mainVerse && <p className="mt-0.5 font-serif text-sm text-gold">{sermon.mainVerse}</p>}
                <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                  {[sermon.subtitle, sermon.theme].filter(Boolean).join(' · ') || 'Mensagem pronta para ministração.'}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-3 pt-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> ~{minutes} min</span>
                  <span>{words} palavras</span>
                  <span>Editado {relativeDate(sermon.updatedAt)}</span>
                </div>
                <div className="mt-4 flex gap-2">
                  <Button className="gold flex-1" onClick={() => router.push(`/pulpito/${sermon.id}`)}>
                    <MonitorPlay className="h-4 w-4" /> Iniciar modo púlpito
                  </Button>
                  <Button variant="outline" size="sm" asChild><Link href={`/sermon/${sermon.id}`}>Editar <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
