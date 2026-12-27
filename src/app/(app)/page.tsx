'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  BookOpen, CalendarDays, Clock, FileText, FolderOpen, History,
  MonitorPlay, Plus, Search, Sparkles, Star, TrendingUp, ArrowRight,
} from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/status-badge'
import { apiGet, apiPost, ApiClientError } from '@/lib/client/api'
import { formatDate, formatDateTime, relativeDate } from '@/lib/utils'
import type { SermonRecord, FolderRecord, PreachingHistoryRecord, CalendarEventRecord } from '@/lib/types'

interface DashboardData {
  stats: {
    totalSermons: number; totalStudies: number; totalFolders: number
    totalMinistered: number; inProgress: number; favoriteSermons: number; totalDocuments: number
  }
  recent: Array<{ targetType: string; targetId: string; progressPercent: number; lastAccessedAt: Date; title: string; subtitle: string }>
  upcomingEvents: CalendarEventRecord[]
  favoriteFolders: FolderRecord[]
  lastEdited: SermonRecord | null
  recentHistory: PreachingHistoryRecord[]
}

export default function DashboardPage() {
  const router = useRouter()
  const [data, setData] = React.useState<DashboardData | null>(null)
  const [creating, setCreating] = React.useState(false)

  React.useEffect(() => {
    apiGet<DashboardData>('/api/dashboard').then(setData).catch((e) => toast.error(e instanceof ApiClientError ? e.message : 'Falha ao carregar o painel.'))
  }, [])

  const newSermon = async () => {
    setCreating(true)
    try {
      const { sermon } = await apiPost<{ sermon: SermonRecord }>('/api/sermons', { title: 'Novo sermão' })
      router.push(`/sermon/${sermon.id}`)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível criar o sermão.')
      setCreating(false)
    }
  }

  if (!data) return (
    <div className="space-y-6 p-4 sm:p-6">
      <Skeleton className="h-10 w-56" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
      <div className="grid gap-4 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-xl" />)}</div>
    </div>
  )

  const cards = [
    { label: 'Total de sermões', value: data.stats.totalSermons, icon: BookOpen, color: 'text-navy dark:text-gold', bg: 'bg-navy/10 dark:bg-gold/10', href: '/biblioteca' },
    { label: 'Em elaboração', value: data.stats.inProgress, icon: Sparkles, color: 'text-amber-700 dark:text-amber-300', bg: 'bg-amber-100 dark:bg-amber-950/50', href: '/biblioteca?status=EM_ELABORACAO' },
    { label: 'Ministrações', value: data.stats.totalMinistered, icon: History, color: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-100 dark:bg-emerald-950/50', href: '/historico' },
    { label: 'Documentos', value: data.stats.totalDocuments, icon: FileText, color: 'text-sky-700 dark:text-sky-300', bg: 'bg-sky-100 dark:bg-sky-950/50', href: '/documentos' },
  ]

  return (
    <div className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Painel ministerial"
        description="Visão geral da sua biblioteca, compromissos e preparo espiritual."
        actions={
          <>
            <Button variant="outline" asChild><Link href="/pesquisa"><Search className="h-4 w-4" /> Buscar</Link></Button>
            <Button className="gold" onClick={newSermon} disabled={creating}>
              <Plus className="h-4 w-4" /> Novo sermão
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, color, bg, href }) => (
          <Link key={label} href={href} className="group">
            <Card className="card-shadow transition-all hover:-translate-y-0.5 hover:border-gold/50">
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-foreground">{value}</p>
                </div>
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${bg} ${color} transition-transform group-hover:scale-105`}>
                  <Icon className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2"><Clock className="h-4 w-4 text-gold" /> Continuar de onde parou</CardTitle>
            <Button variant="ghost" size="sm" asChild><Link href="/biblioteca">Ver todos <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.recent.length === 0 && !data.lastEdited && (
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhum sermão aberto recentemente. Crie seu primeiro sermão para começar.</p>
            )}
            {data.recent.map((item) => (
              <Link key={`${item.targetType}-${item.targetId}`} href={item.targetType === 'SERMON' ? `/sermon/${item.targetId}` : `/documento/${item.targetId}`}
                className="flex items-center gap-3 rounded-lg border border-border/70 bg-muted/40 p-3 transition-colors hover:border-gold/50 hover:bg-accent/50">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card text-gold">
                  {item.targetType === 'SERMON' ? <BookOpen className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{item.subtitle} · {relativeDate(item.lastAccessedAt)}</p>
                </div>
                <div className="w-20 text-right">
                  <div className="text-xs font-medium text-muted-foreground">{Math.round(item.progressPercent)}%</div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, item.progressPercent)}%` }} /></div>
                </div>
              </Link>
            ))}
            {data.recent.length === 0 && data.lastEdited && (
              <Link href={`/sermon/${data.lastEdited.id}`} className="flex items-center gap-3 rounded-lg border border-border p-3 hover:border-gold/50">
                <BookOpen className="h-5 w-5 text-gold" />
                <div className="min-w-0 flex-1"><p className="truncate font-medium">{data.lastEdited.title}</p><p className="text-xs text-muted-foreground">Última edição: {relativeDate(data.lastEdited.updatedAt)}</p></div>
                <StatusBadge status={data.lastEdited.status} />
              </Link>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-gold" /> Próximas ministrações</CardTitle>
            <Button variant="ghost" size="sm" asChild><Link href="/agenda">Agenda</Link></Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.upcomingEvents.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhum compromisso agendado.</p>
            ) : data.upcomingEvents.map((event) => (
              <div key={event.id} className="rounded-lg border border-border/70 bg-muted/40 p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium leading-snug">{event.title}</p>
                  <Badge variant="gold">{formatDate(event.startsAt, { day: '2-digit', month: 'short' })}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(event.startsAt)}{event.church ? ` · ${event.church}` : ''}</p>
                {event.sermonId && <Link href={`/pulpito/${event.sermonId}`} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-gold hover:underline"><MonitorPlay className="h-3.5 w-3.5" /> Abrir no púlpito</Link>}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2"><Star className="h-4 w-4 text-gold" /> Pastas favoritas</CardTitle>
            <Button variant="ghost" size="sm" asChild><Link href="/favoritos">Ver mais</Link></Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.favoriteFolders.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Marque pastas como favoritas para acesso rápido.</p>
            ) : data.favoriteFolders.map((folder) => (
              <Link key={folder.id} href={`/biblioteca?pasta=${folder.id}`} className="flex items-center gap-3 rounded-lg p-2.5 hover:bg-muted">
                <FolderOpen className="h-5 w-5" style={{ color: folder.color }} />
                <span className="truncate text-sm font-medium">{folder.name}</span>
                <ArrowRight className="ml-auto h-3.5 w-3.5 text-muted-foreground" />
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2"><TrendingUp className="h-4 w-4 text-gold" /> Últimas ministrações</CardTitle>
            <Button variant="ghost" size="sm" asChild><Link href="/historico">Histórico completo</Link></Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.recentHistory.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Registre uma ministração para acompanhar seu histórico.</p>
            ) : data.recentHistory.map((h) => (
              <div key={h.id} className="flex items-center gap-3 rounded-lg border border-border/70 p-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-gold"><History className="h-4 w-4" /></div>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{h.title}</p><p className="text-xs text-muted-foreground">{formatDate(h.ministeredAt)}{h.church ? ` · ${h.church}` : ''}</p></div>
                {h.actualMinutes ? <Badge variant="outline">{h.actualMinutes} min</Badge> : null}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
