'use client'

import * as React from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  CalendarDays, ChevronLeft, ChevronRight, Clock, MapPin, Pencil,
  Plus, Trash2, User, BookOpen,
} from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { apiDelete, apiGet, apiPatch, apiPost, ApiClientError } from '@/lib/client/api'
import { cn, formatDateTime } from '@/lib/utils'
import type { CalendarEventRecord, SermonRecord } from '@/lib/types'

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const EVENT_TYPES: Record<string, string> = {
  CULTO: 'Culto', PREGACAO: 'Pregação', CONFERENCIA: 'Conferência', CONGRESSO: 'Congresso',
  CAMPANHA: 'Campanha', EBD: 'EBD', ESTUDO_BIBLICO: 'Estudo bíblico', COMPROMISSO: 'Compromisso',
}
const EVENT_STATUS: Record<string, string> = {
  AGENDADO: 'Agendado', CONFIRMADO: 'Confirmado', CANCELADO: 'Cancelado', CONCLUIDO: 'Concluído',
}

const toLocalInput = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const emptyForm = () => {
  const start = new Date()
  start.setHours(9, 0, 0, 0)
  return {
    title: '', startsAt: toLocalInput(start), endsAt: '', location: '', church: '',
    address: '', responsible: '', notes: '', sermonId: '', status: 'AGENDADO', eventType: 'CULTO',
  }
}

export default function CalendarPage() {
  const [now] = React.useState(() => new Date())
  const [year, setYear] = React.useState(now.getFullYear())
  const [month, setMonth] = React.useState(now.getMonth())
  const [selectedDay, setSelectedDay] = React.useState(now.getDate())
  const [events, setEvents] = React.useState<CalendarEventRecord[]>([])
  const [sermons, setSermons] = React.useState<SermonRecord[]>([])
  const [loading, setLoading] = React.useState(true)
  const [dialog, setDialog] = React.useState<null | { mode: 'criar' | 'editar'; event?: CalendarEventRecord }>(null)
  const [form, setForm] = React.useState(emptyForm)
  const [saving, setSaving] = React.useState(false)
  const [confirmDelete, setConfirmDelete] = React.useState<CalendarEventRecord | null>(null)

  const load = React.useCallback(async () => {
    const from = new Date(year, month, 1).toISOString().slice(0, 10)
    const to = new Date(year, month + 1, 0).toISOString().slice(0, 10)
    try {
      const [e, s] = await Promise.all([
        apiGet<{ events: CalendarEventRecord[] }>(`/api/calendar?de=${from}&ate=${to}`),
        apiGet<{ sermons: SermonRecord[] }>('/api/sermons?limite=300'),
      ])
      setEvents(e.events)
      setSermons(s.sermons)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao carregar a agenda.')
    } finally {
      setLoading(false)
    }
  }, [year, month])

  React.useEffect(() => {
    void (async () => { await load() })()
  }, [load])

  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }))
  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1)
    setYear(d.getFullYear())
    setMonth(d.getMonth())
    setSelectedDay(1)
  }

  const openCreate = () => {
    const formEmpty = emptyForm()
    formEmpty.startsAt = toLocalInput(new Date(year, month, selectedDay, 9, 0))
    setForm(formEmpty)
    setDialog({ mode: 'criar' })
  }
  const openEdit = (event: CalendarEventRecord) => {
    setForm({
      title: event.title,
      startsAt: toLocalInput(new Date(event.startsAt)),
      endsAt: event.endsAt ? toLocalInput(new Date(event.endsAt)) : '',
      location: event.location ?? '', church: event.church ?? '', address: event.address ?? '',
      responsible: event.responsible ?? '', notes: event.notes ?? '', sermonId: event.sermonId ?? '',
      status: event.status, eventType: event.eventType,
    })
    setDialog({ mode: 'editar', event })
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {
        title: form.title.trim(),
        startsAt: new Date(form.startsAt).toISOString(),
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
        location: form.location.trim() || null,
        church: form.church.trim() || null,
        address: form.address.trim() || null,
        responsible: form.responsible.trim() || null,
        notes: form.notes.trim() || null,
        sermonId: form.sermonId || null,
        status: form.status,
        eventType: form.eventType,
      }
      if (dialog?.mode === 'editar' && dialog.event) await apiPatch(`/api/calendar/${dialog.event.id}`, payload)
      else await apiPost('/api/calendar', payload)
      toast.success(dialog?.mode === 'editar' ? 'Compromisso atualizado.' : 'Compromisso agendado.')
      setDialog(null)
      await load()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível salvar o compromisso.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!confirmDelete) return
    try {
      await apiDelete(`/api/calendar/${confirmDelete.id}`)
      toast.success('Compromisso removido.')
      setConfirmDelete(null)
      await load()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível remover o compromisso.')
    }
  }

  const firstWeekday = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = Array.from({ length: Math.ceil((firstWeekday + daysInMonth) / 7) * 7 }, (_, i) => i - firstWeekday + 1)
  const dayEvents = (day: number) => events.filter((ev) => {
    const d = new Date(ev.startsAt)
    return d.getFullYear() === year && d.getMonth() === month && d.getDate() === day
  })
  const selected = dayEvents(selectedDay).sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
  const upcoming = events.filter((ev) => new Date(ev.startsAt).getTime() >= now.getTime())
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()).slice(0, 5)

  return (
    <div className="mx-auto max-w-[1400px] p-4 sm:p-6 lg:p-8">
      <PageHeader title="Agenda ministerial" description="Programe cultos, pregações, estudos e compromissos com o sermão vinculado."
        actions={<Button className="gold" onClick={openCreate}><Plus className="h-4 w-4" /> Novo compromisso</Button>} />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="rounded-xl border border-border bg-card p-4 card-shadow">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">{MONTHS[month]} {year}</h2>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" onClick={() => shiftMonth(-1)} aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></Button>
              <Button variant="outline" size="sm" onClick={() => { const d = new Date(); setYear(d.getFullYear()); setMonth(d.getMonth()); setSelectedDay(d.getDate()) }}>Hoje</Button>
              <Button variant="ghost" size="icon-sm" onClick={() => shiftMonth(1)} aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
            {WEEKDAYS.map((w) => <div key={w} className="py-1.5">{w}</div>)}
          </div>
          {loading ? <Skeleton className="mt-2 h-80 w-full" /> : (
            <div className="mt-1 grid grid-cols-7 gap-1">
              {cells.map((day, i) => {
                const valid = day > 0 && day <= daysInMonth
                const list = valid ? dayEvents(day) : []
                const isToday = valid && year === now.getFullYear() && month === now.getMonth() && day === now.getDate()
                return (
                  <button key={i} type="button" disabled={!valid} onClick={() => setSelectedDay(day)}
                    className={cn('flex min-h-[76px] flex-col rounded-lg border p-1.5 text-left transition-colors disabled:opacity-30',
                      selectedDay === day && valid ? 'border-gold bg-accent' : 'border-border hover:bg-muted/60',
                      isToday && 'ring-1 ring-gold/60')}>
                    <span className={cn('text-xs font-semibold', isToday ? 'text-gold' : 'text-muted-foreground')}>{valid ? day : ''}</span>
                    <div className="mt-1 space-y-0.5">
                      {list.slice(0, 2).map((ev) => (
                        <span key={ev.id} className={cn('block truncate rounded px-1 py-0.5 text-[10px]',
                          ev.status === 'CANCELADO' ? 'line-through opacity-60' : 'bg-navy/10 text-navy dark:bg-gold/15 dark:text-gold')}>
                          {new Date(ev.startsAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} {ev.title}
                        </span>
                      ))}
                      {list.length > 2 && <span className="px-1 text-[10px] text-muted-foreground">+{list.length - 2}</span>}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4 card-shadow">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><CalendarDays className="h-4 w-4 text-gold" /> {selectedDay} de {MONTHS[month]}</h2>
            {selected.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">Nenhum compromisso neste dia.</p>
            ) : (
              <div className="space-y-2">
                {selected.map((ev) => (
                  <div key={ev.id} className="rounded-lg border border-border p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold">{ev.title}</p>
                        <p className="mt-1 flex items-center gap-1 text-muted-foreground"><Clock className="h-3 w-3" /> {formatDateTime(ev.startsAt)}{ev.endsAt ? ` – ${new Date(ev.endsAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}</p>
                        {ev.location && <p className="mt-1 flex items-center gap-1 text-muted-foreground"><MapPin className="h-3 w-3" /> {ev.location}</p>}
                        {ev.responsible && <p className="mt-1 flex items-center gap-1 text-muted-foreground"><User className="h-3 w-3" /> {ev.responsible}</p>}
                        {ev.sermonId && <Link href={`/sermon/${ev.sermonId}`} className="mt-1 inline-flex items-center gap-1 text-gold hover:underline"><BookOpen className="h-3 w-3" /> Abrir sermão vinculado</Link>}
                        <div className="mt-2 flex flex-wrap gap-1"><Badge variant="outline">{EVENT_TYPES[ev.eventType]}</Badge><Badge variant="gold">{EVENT_STATUS[ev.status]}</Badge></div>
                      </div>
                      <div className="flex shrink-0 gap-0.5">
                        <Button variant="ghost" size="icon-sm" onClick={() => openEdit(ev)} title="Editar"><Pencil className="h-3.5 w-3.5" /></Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => setConfirmDelete(ev)} title="Excluir"><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-4 card-shadow">
            <h2 className="mb-3 text-sm font-semibold">Próximos compromissos</h2>
            {upcoming.length === 0 ? <p className="text-xs text-muted-foreground">Nenhum compromisso futuro agendado.</p> : (
              <div className="space-y-2">
                {upcoming.map((ev) => (
                  <button key={ev.id} type="button" onClick={() => { const d = new Date(ev.startsAt); setYear(d.getFullYear()); setMonth(d.getMonth()); setSelectedDay(d.getDate()) }}
                    className="flex w-full items-center gap-2 rounded-lg border border-border p-2.5 text-left text-xs hover:border-gold/50">
                    <span className="rounded bg-accent px-1.5 py-1 font-semibold text-gold">{new Date(ev.startsAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</span>
                    <span className="min-w-0 flex-1 truncate">{ev.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <Dialog open={Boolean(dialog)} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader><DialogTitle>{dialog?.mode === 'editar' ? 'Editar compromisso' : 'Novo compromisso'}</DialogTitle><DialogDescription>Preencha os detalhes da ministração ou evento.</DialogDescription></DialogHeader>
          <form onSubmit={save} className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="ev-title">Título *</Label><Input id="ev-title" required maxLength={200} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex.: Culto dominical manhã" /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="ev-start">Início *</Label><Input id="ev-start" type="datetime-local" required value={form.startsAt} onChange={(e) => set('startsAt', e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="ev-end">Fim</Label><Input id="ev-end" type="datetime-local" value={form.endsAt} onChange={(e) => set('endsAt', e.target.value)} /></div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label>Tipo</Label><Select value={form.eventType} onValueChange={(v) => set('eventType', v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(EVENT_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
              <div className="space-y-1.5"><Label>Status</Label><Select value={form.status} onValueChange={(v) => set('status', v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(EVENT_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="ev-loc">Local</Label><Input id="ev-loc" value={form.location} onChange={(e) => set('location', e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="ev-resp">Responsável</Label><Input id="ev-resp" value={form.responsible} onChange={(e) => set('responsible', e.target.value)} /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="ev-church">Igreja</Label><Input id="ev-church" value={form.church} onChange={(e) => set('church', e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="ev-address">Endereço</Label><Input id="ev-address" value={form.address} onChange={(e) => set('address', e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Sermão vinculado</Label>
              <Select value={form.sermonId || '__none'} onValueChange={(v) => set('sermonId', v === '__none' ? '' : v)}>
                <SelectTrigger><SelectValue placeholder="Nenhum" /></SelectTrigger>
                <SelectContent><SelectItem value="__none">Nenhum</SelectItem>{sermons.map((s) => <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="ev-notes">Observações</Label><Textarea id="ev-notes" className="min-h-[80px]" value={form.notes} onChange={(e) => set('notes', e.target.value)} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancelar</Button>
              <Button type="submit" className="gold" disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Excluir compromisso?" description={confirmDelete?.title} confirmLabel="Excluir" destructive onConfirm={remove} />
    </div>
  )
}
