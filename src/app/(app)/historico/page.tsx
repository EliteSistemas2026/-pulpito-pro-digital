'use client'

import * as React from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  BookOpen, CalendarDays, Clock, Church, History, MapPin, Plus,
  Star, Trash2, Users,
} from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { apiDelete, apiGet, apiPost, ApiClientError } from '@/lib/client/api'
import { cn, formatDateTime } from '@/lib/utils'
import type { PreachingHistoryRecord, SermonRecord } from '@/lib/types'

interface Stats {
  total: number
  totalMinutes: number
  churches: number
  cities: number
  bySermon: Record<string, number>
}

const toLocalInput = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const emptyForm = () => ({
  sermonId: '', title: '', ministeredAt: toLocalInput(new Date()), church: '',
  congregation: '', city: '', serviceType: '', event: '', plannedMinutes: '',
  actualMinutes: '', notes: '', rating: '',
})

export default function HistoryPage() {
  const [history, setHistory] = React.useState<PreachingHistoryRecord[]>([])
  const [stats, setStats] = React.useState<Stats>({ total: 0, totalMinutes: 0, churches: 0, cities: 0, bySermon: {} })
  const [sermons, setSermons] = React.useState<SermonRecord[]>([])
  const [loading, setLoading] = React.useState(true)
  const [churchFilter, setChurchFilter] = React.useState('')
  const [cityFilter, setCityFilter] = React.useState('')
  const [dateFrom, setDateFrom] = React.useState('')
  const [dateTo, setDateTo] = React.useState('')
  const [dialog, setDialog] = React.useState(false)
  const [form, setForm] = React.useState(emptyForm)
  const [saving, setSaving] = React.useState(false)
  const [confirmDelete, setConfirmDelete] = React.useState<PreachingHistoryRecord | null>(null)

  const load = React.useCallback(async () => {
    const params = new URLSearchParams()
    if (churchFilter.trim()) params.set('igreja', churchFilter.trim())
    if (cityFilter.trim()) params.set('cidade', cityFilter.trim())
    if (dateFrom) params.set('de', dateFrom)
    if (dateTo) params.set('ate', dateTo)
    try {
      const [h, s] = await Promise.all([
        apiGet<{ history: PreachingHistoryRecord[]; stats: Stats }>(`/api/history?${params.toString()}`),
        apiGet<{ sermons: SermonRecord[] }>('/api/sermons?limite=300'),
      ])
      setHistory(h.history)
      setStats(h.stats)
      setSermons(s.sermons)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao carregar o histórico.')
    } finally {
      setLoading(false)
    }
  }, [churchFilter, cityFilter, dateFrom, dateTo])

  React.useEffect(() => {
    const t = setTimeout(() => { void (async () => { await load() })() }, 180)
    return () => clearTimeout(t)
  }, [load])

  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }))

  const selectSermon = (id: string) => {
    const sermon = sermons.find((s) => s.id === id)
    set('sermonId', id)
    if (sermon && !form.title.trim()) set('title', sermon.title)
  }

  const openCreate = () => {
    setForm(emptyForm())
    setDialog(true)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await apiPost('/api/history', {
        sermonId: form.sermonId || null,
        title: form.title.trim(),
        ministeredAt: new Date(form.ministeredAt).toISOString(),
        church: form.church.trim() || null,
        congregation: form.congregation.trim() || null,
        city: form.city.trim() || null,
        serviceType: form.serviceType.trim() || null,
        event: form.event.trim() || null,
        plannedMinutes: form.plannedMinutes ? Number(form.plannedMinutes) : null,
        actualMinutes: form.actualMinutes ? Number(form.actualMinutes) : null,
        notes: form.notes.trim() || null,
        rating: form.rating ? Number(form.rating) : null,
      })
      toast.success('Ministração registrada no histórico.')
      setDialog(false)
      await load()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível registrar a ministração.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!confirmDelete) return
    try {
      await apiDelete(`/api/history/${confirmDelete.id}`)
      toast.success('Registro removido.')
      setConfirmDelete(null)
      await load()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível remover o registro.')
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] p-4 sm:p-6 lg:p-8">
      <PageHeader title="Histórico de ministrações" description="Registre cada mensagem pregada, igreja, duração e avaliação para acompanhar sua trajetória."
        actions={<Button className="gold" onClick={openCreate}><Plus className="h-4 w-4" /> Registrar ministração</Button>} />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Ministrações', value: stats.total, icon: History },
          { label: 'Tempo total', value: `${Math.floor(stats.totalMinutes / 60)}h ${stats.totalMinutes % 60}min`, icon: Clock },
          { label: 'Igrejas', value: stats.churches, icon: Church },
          { label: 'Cidades', value: stats.cities, icon: MapPin },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 card-shadow">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-gold/10 dark:text-gold"><Icon className="h-5 w-5" /></div>
            <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-bold">{value}</p></div>
          </div>
        ))}
      </div>

      <div className="mb-5 grid gap-3 rounded-xl border border-border bg-card p-4 card-shadow sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5"><Label htmlFor="h-church">Igreja</Label><Input id="h-church" value={churchFilter} onChange={(e) => setChurchFilter(e.target.value)} placeholder="Filtrar igreja" /></div>
        <div className="space-y-1.5"><Label htmlFor="h-city">Cidade</Label><Input id="h-city" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} placeholder="Filtrar cidade" /></div>
        <div className="space-y-1.5"><Label htmlFor="h-from">De</Label><Input id="h-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="h-to">Até</Label><Input id="h-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} /></div>
      </div>

      {loading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
      ) : history.length === 0 ? (
        <EmptyState icon={History} title="Nenhuma ministração registrada"
          description="Registre suas pregações manualmente ou encerre uma sessão no Modo Púlpito salvando no histórico."
          action={<Button className="gold" onClick={openCreate}><Plus className="h-4 w-4" /> Registrar agora</Button>} />
      ) : (
        <div className="space-y-3">
          {history.map((item) => (
            <div key={item.id} className="rounded-xl border border-border bg-card p-4 card-shadow">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold sm:text-base">{item.title}</h2>
                    {item.rating && (
                      <span className="inline-flex items-center gap-0.5 text-xs text-gold" title={`Avaliação ${item.rating}/5`}>
                        <Star className="h-3.5 w-3.5 fill-current" /> {item.rating}/5
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> {formatDateTime(item.ministeredAt)}</span>
                    {item.church && <span className="inline-flex items-center gap-1"><Church className="h-3.5 w-3.5" /> {item.church}</span>}
                    {item.city && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {item.city}</span>}
                    {item.congregation && <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {item.congregation}</span>}
                    {item.actualMinutes != null && <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {item.actualMinutes} min</span>}
                  </div>
                  {(item.serviceType || item.event) && <div className="mt-2 flex flex-wrap gap-1.5">
                    {item.serviceType && <Badge variant="outline">{item.serviceType}</Badge>}
                    {item.event && <Badge variant="gold">{item.event}</Badge>}
                  </div>}
                  {item.notes && <p className="mt-2 whitespace-pre-line text-xs text-muted-foreground">{item.notes}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {item.sermonId && <Button variant="outline" size="sm" asChild><Link href={`/sermon/${item.sermonId}`}><BookOpen className="h-3.5 w-3.5" /> Sermão</Link></Button>}
                  <Button variant="ghost" size="icon-sm" onClick={() => setConfirmDelete(item)} title="Excluir registro" aria-label="Excluir registro"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader><DialogTitle>Registrar ministração</DialogTitle><DialogDescription>Documente os detalhes da mensagem ministrada.</DialogDescription></DialogHeader>
          <form onSubmit={save} className="space-y-3">
            <div className="space-y-1.5"><Label>Sermão vinculado</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.sermonId} onChange={(e) => selectSermon(e.target.value)}>
                <option value="">Nenhum / mensagem avulsa</option>
                {sermons.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="hist-title">Título *</Label><Input id="hist-title" required maxLength={200} value={form.title} onChange={(e) => set('title', e.target.value)} /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="hist-when">Data e hora *</Label><Input id="hist-when" type="datetime-local" required value={form.ministeredAt} onChange={(e) => set('ministeredAt', e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="hist-church">Igreja</Label><Input id="hist-church" value={form.church} onChange={(e) => set('church', e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="hist-city">Cidade</Label><Input id="hist-city" value={form.city} onChange={(e) => set('city', e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="hist-cong">Congregação</Label><Input id="hist-cong" value={form.congregation} onChange={(e) => set('congregation', e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="hist-service">Tipo de culto</Label><Input id="hist-service" value={form.serviceType} onChange={(e) => set('serviceType', e.target.value)} placeholder="Ex.: Culto dominical" /></div>
              <div className="space-y-1.5"><Label htmlFor="hist-event">Evento</Label><Input id="hist-event" value={form.event} onChange={(e) => set('event', e.target.value)} placeholder="Ex.: Conferência" /></div>
              <div className="space-y-1.5"><Label htmlFor="hist-planned">Duração planejada (min)</Label><Input id="hist-planned" type="number" min={0} max={600} value={form.plannedMinutes} onChange={(e) => set('plannedMinutes', e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="hist-actual">Duração real (min)</Label><Input id="hist-actual" type="number" min={0} max={600} value={form.actualMinutes} onChange={(e) => set('actualMinutes', e.target.value)} /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="hist-rating">Avaliação (1 a 5)</Label>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => set('rating', form.rating === String(n) ? '' : String(n))}
                    className={cn('rounded-md p-1.5 transition-colors', Number(form.rating) >= n ? 'text-gold' : 'text-muted-foreground hover:text-gold')} title={`${n} estrela(s)`}>
                    <Star className={cn('h-5 w-5', Number(form.rating) >= n && 'fill-current')} />
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="hist-notes">Observações</Label><Textarea id="hist-notes" className="min-h-[80px]" value={form.notes} onChange={(e) => set('notes', e.target.value)} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(false)}>Cancelar</Button>
              <Button type="submit" className="gold" disabled={saving}>{saving ? 'Salvando...' : 'Salvar registro'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Excluir registro do histórico?" description={confirmDelete?.title} confirmLabel="Excluir" destructive onConfirm={remove} />
    </div>
  )
}
