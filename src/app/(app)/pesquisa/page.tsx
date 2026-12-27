'use client'

import * as React from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ArrowRight, BookOpen, CalendarDays, FileText, Folder, History, Search, X } from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { apiGet, ApiClientError } from '@/lib/client/api'
import { SERMON_STATUS, SERMON_TYPES } from '@/components/status-badge'
import { BIBLE_BOOKS, getReferenceText, parseReference } from '@/lib/bible/books'
import type { SearchResult } from '@/lib/repositories/life'

const TYPE_LABEL: Record<SearchResult['type'], string> = {
  SERMON: 'Sermão', DOCUMENT: 'Documento', FOLDER: 'Pasta', HISTORY: 'Histórico', EVENT: 'Agenda',
}
const TYPE_ICON = {
  SERMON: BookOpen, DOCUMENT: FileText, FOLDER: Folder, HISTORY: History, EVENT: CalendarDays,
}

export default function SearchPage() {
  const [query, setQuery] = React.useState('')
  const [debounced, setDebounced] = React.useState('')
  const [results, setResults] = React.useState<SearchResult[]>([])
  const [loading, setLoading] = React.useState(false)
  const [scope, setScope] = React.useState('TODOS')
  const [status, setStatus] = React.useState('')
  const [sermonType, setSermonType] = React.useState('')
  const [bibleBook, setBibleBook] = React.useState('')
  const [dateFrom, setDateFrom] = React.useState('')
  const [dateTo, setDateTo] = React.useState('')
  const [verse, setVerse] = React.useState<{ display: string; text: string } | null>(null)

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 280)
    return () => clearTimeout(t)
  }, [query])

  React.useEffect(() => {
    const run = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams()
        if (debounced) params.set('q', debounced)
        if (scope !== 'TODOS') params.set('escopo', scope)
        if (status) params.set('status', status)
        if (sermonType) params.set('tipo', sermonType)
        if (bibleBook) params.set('livro', bibleBook)
        if (dateFrom) params.set('de', dateFrom)
        if (dateTo) params.set('ate', dateTo)
        const { results: list } = await apiGet<{ results: SearchResult[] }>(`/api/search?${params.toString()}`)
        setResults(list)
        if (debounced && parseReference(debounced)) {
          const ref = await getReferenceText(debounced)
          if (ref) setVerse({ display: ref.display, text: ref.text })
          else setVerse(null)
        } else setVerse(null)
      } catch (error) {
        toast.error(error instanceof ApiClientError ? error.message : 'Falha na pesquisa.')
      } finally {
        setLoading(false)
      }
    }
    void run()
  }, [debounced, scope, status, sermonType, bibleBook, dateFrom, dateTo])

  const clearFilters = () => {
    setScope('TODOS'); setStatus(''); setSermonType(''); setBibleBook(''); setDateFrom(''); setDateTo('')
  }

  const hasFilters = scope !== 'TODOS' || status || sermonType || bibleBook || dateFrom || dateTo

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6 lg:p-8">
      <PageHeader title="Pesquisa global" description="Busque sem acentos em sermões, documentos, pastas, agenda e histórico." />
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <Input autoFocus className="h-12 pl-11 pr-10 text-base" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Ex.: graça, João 3.16, domingo, batismo..." />
        {query && <button type="button" onClick={() => setQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Limpar busca"><X className="h-4 w-4" /></button>}
      </div>

      <div className="mt-4 grid gap-3 rounded-xl border border-border bg-card p-4 card-shadow sm:grid-cols-3">
        <div className="space-y-1.5"><Label>Escopo</Label>
          <Select value={scope} onValueChange={setScope}><SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="TODOS">Todos os registros</SelectItem>
              <SelectItem value="SERMON">Sermões</SelectItem>
              <SelectItem value="DOCUMENT">Documentos</SelectItem>
              <SelectItem value="FOLDER">Pastas</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5"><Label>Status do sermão</Label>
          <Select value={status || '__all'} onValueChange={(v) => setStatus(v === '__all' ? '' : v)}><SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="__all">Qualquer</SelectItem>{Object.entries(SERMON_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5"><Label>Tipo</Label>
          <Select value={sermonType || '__all'} onValueChange={(v) => setSermonType(v === '__all' ? '' : v)}><SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="__all">Qualquer</SelectItem>{Object.entries(SERMON_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5"><Label>Livro bíblico</Label>
          <Select value={bibleBook || '__all'} onValueChange={(v) => setBibleBook(v === '__all' ? '' : v)}><SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="__all">Qualquer</SelectItem>{BIBLE_BOOKS.map((b) => <SelectItem key={b.n} value={b.name}>{b.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5"><Label htmlFor="from">De</Label><Input id="from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="to">Até</Label><Input id="to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} /></div>
        {hasFilters && <div className="sm:col-span-3"><Button variant="ghost" size="sm" onClick={clearFilters}><X className="h-3.5 w-3.5" /> Limpar filtros</Button></div>}
      </div>

      {verse && (
        <div className="mt-5 rounded-xl border border-gold/40 bg-accent/50 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-accent-foreground">{verse.display} · João Ferreira de Almeida</h2>
            <Button variant="outline" size="sm" asChild><Link href={`/biblia?ref=${encodeURIComponent(debounced)}`}>Abrir na Bíblia <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
          </div>
          <p className="mt-3 whitespace-pre-line font-serif text-sm leading-relaxed">{verse.text}</p>
        </div>
      )}

      <div className="mt-6">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {loading ? 'Pesquisando...' : `${results.length} resultado(s)`}
        </p>
        {loading ? (
          <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
        ) : results.length === 0 ? (
          <EmptyState icon={Search} title="Nenhum resultado" description="Tente termos diferentes, sem acentos, ou ajuste os filtros." />
        ) : (
          <div className="space-y-2">
            {results.map((r) => {
              const Icon = TYPE_ICON[r.type]
              return (
                <Link key={`${r.type}-${r.id}`} href={r.href}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 card-shadow transition-colors hover:border-gold/60">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-gold/10 dark:text-gold"><Icon className="h-5 w-5" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold">{r.title}</span>
                      <Badge variant="outline" className="text-[10px]">{TYPE_LABEL[r.type]}</Badge>
                    </div>
                    {r.description && <p className="mt-0.5 truncate text-xs text-muted-foreground">{r.description}</p>}
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
