'use client'

import * as React from 'react'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import {
  Bookmark, ChevronLeft, ChevronRight, Copy, Loader2,
  NotebookPen, PanelRight, Search, Star, Trash2, X,
} from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { apiGet, apiPost, ApiClientError } from '@/lib/client/api'
import { cn } from '@/lib/utils'
import { BIBLE_BOOKS, loadBibleText, parseReference, type BibleCacheData } from '@/lib/bible/books'
import type { BibleBookmarkRecord, BibleNoteRecord, SermonRecord } from '@/lib/types'

function BibleContent() {
  const searchParams = useSearchParams()
  const initialRef = searchParams.get('ref') ?? ''
  const initialParsed = React.useMemo(() => parseReference(initialRef), [initialRef])

  const [bookNumber, setBookNumber] = React.useState(initialParsed?.book.n ?? 43)
  const [chapter, setChapter] = React.useState(initialParsed?.chapter ?? 1)
  const [selectedVerse, setSelectedVerse] = React.useState<number | null>(initialParsed?.verseStart ?? null)
  const [bible, setBible] = React.useState<BibleCacheData | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [refInput, setRefInput] = React.useState(initialRef)
  const [bookmarks, setBookmarks] = React.useState<BibleBookmarkRecord[]>([])
  const [notes, setNotes] = React.useState<BibleNoteRecord[]>([])
  const [sermons, setSermons] = React.useState<SermonRecord[]>([])
  const [panelOpen, setPanelOpen] = React.useState(false)
  const [noteReference, setNoteReference] = React.useState('')
  const [noteContent, setNoteContent] = React.useState('')
  const [noteSermonId, setNoteSermonId] = React.useState('')
  const [savingNote, setSavingNote] = React.useState(false)
  const [copied, setCopied] = React.useState(false)

  const book = BIBLE_BOOKS.find((b) => b.n === bookNumber) ?? BIBLE_BOOKS[0]

  const load = React.useCallback(async () => {
    try {
      const [text, aux] = await Promise.all([
        loadBibleText(),
        apiGet<{ bookmarks: BibleBookmarkRecord[]; notes: BibleNoteRecord[] }>('/api/bible'),
        apiGet<{ sermons: SermonRecord[] }>('/api/sermons?limite=300').then((r) => setSermons(r.sermons)).catch(() => undefined),
      ])
      setBible(text)
      setBookmarks(aux.bookmarks)
      setNotes(aux.notes)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível carregar a Bíblia.')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void (async () => { await load() })()
  }, [load])

  const focusVerse = React.useMemo(() => parseReference(refInput)?.verseStart ?? selectedVerse, [refInput, selectedVerse])

  const verses = React.useMemo(() => {
    if (!bible) return []
    const dataBook = bible.books.find((b) => b.n === bookNumber)
    return dataBook?.chapters[chapter - 1] ?? []
  }, [bible, bookNumber, chapter])

  const currentRefBase = `${book.name} ${chapter}`
  const isBookmarked = (verse: number) => bookmarks.some((b) => b.reference === `${currentRefBase}.${verse}`)
  const notesForChapter = notes.filter((n) => n.reference.startsWith(`${currentRefBase}.`) || n.reference === currentRefBase)

  const navigate = (nextBook: number, nextChapter: number, verse?: number) => {
    const targetBook = BIBLE_BOOKS.find((b) => b.n === nextBook)
    if (!targetBook) return
    const clampedChapter = Math.max(1, Math.min(targetBook.chapters, nextChapter))
    setBookNumber(nextBook)
    setChapter(clampedChapter)
    setSelectedVerse(verse ?? null)
    setRefInput('')
  }

  const goReference = () => {
    const parsed = parseReference(refInput)
    if (!parsed) {
      toast.error('Referência não reconhecida. Ex.: João 3.16, Sl 23, Rm 8.28-30.')
      return
    }
    navigate(parsed.book.n, parsed.chapter, parsed.verseStart)
    setRefInput(parsed.display)
    toast.success(`Abrindo ${parsed.display}`)
  }

  const toggleBookmark = async (verse: number) => {
    const reference = `${currentRefBase}.${verse}`
    try {
      const res = await apiPost<{ bookmarked: boolean }>('/api/bible', {
        action: 'marcador', reference, book: book.name, chapter, verse, translation: bible?.translation ?? 'ARC',
      })
      if (res.bookmarked) {
        setBookmarks((prev) => [{ id: `temp-${Date.now()}`, userId: '', reference, book: book.name, chapter, verse, translation: bible?.translation ?? 'ARC', createdAt: new Date() }, ...prev])
        toast.success(`Marcador adicionado a ${reference}`)
      } else {
        setBookmarks((prev) => prev.filter((b) => b.reference !== reference))
        toast.info(`Marcador removido de ${reference}`)
      }
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível salvar o marcador.')
    }
  }

  const openNotes = (reference: string) => {
    setNoteReference(reference)
    const existing = notes.find((n) => n.reference === reference)
    setNoteContent(existing?.content ?? '')
    setNoteSermonId(existing?.sermonId ?? '')
    setPanelOpen(true)
  }

  const saveNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!noteReference.trim() || !noteContent.trim()) return
    setSavingNote(true)
    try {
      const { note } = await apiPost<{ note: BibleNoteRecord }>('/api/bible', {
        action: 'nota', reference: noteReference.trim(), content: noteContent.trim(), sermonId: noteSermonId || null,
      })
      setNotes((prev) => [note, ...prev.filter((n) => n.reference !== note.reference)])
      toast.success('Anotação salva.')
      setNoteContent('')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível salvar a anotação.')
    } finally {
      setSavingNote(false)
    }
  }

  const deleteNote = async (id: string) => {
    try {
      await apiPost('/api/bible', { action: 'excluir-nota', id })
      setNotes((prev) => prev.filter((n) => n.id !== id))
      toast.success('Anotação removida.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível remover a anotação.')
    }
  }

  const deleteBookmark = async (id: string) => {
    try {
      await apiPost('/api/bible', { action: 'excluir-marcador', id })
      setBookmarks((prev) => prev.filter((b) => b.id !== id))
      toast.success('Marcador removido.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível remover o marcador.')
    }
  }

  const copyReference = async () => {
    const reference = focusVerse ? `${currentRefBase}.${focusVerse}` : currentRefBase
    const text = verses.map((v, i) => `${i + 1} ${v}`).join('\n')
    try {
      await navigator.clipboard.writeText(`${reference} — ${bible?.translation ?? 'Almeida'}\n${text}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      toast.success('Texto copiado.')
    } catch {
      toast.error('Não foi possível copiar o texto.')
    }
  }

  return (
    <div className="mx-auto max-w-[1400px] p-4 sm:p-6 lg:p-8">
      <PageHeader title="Bíblia e referências"
        description={`${bible?.translation ?? 'João Ferreira de Almeida'} · 66 livros · carregamento sob demanda e leitura offline.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={copyReference} disabled={!bible}><Copy className="h-4 w-4" /> <span className="hidden sm:inline">{copied ? 'Copiado!' : 'Copiar capítulo'}</span></Button>
            <Button variant="outline" onClick={() => setPanelOpen((v) => !v)}><PanelRight className="h-4 w-4" /> Marcadores e notas</Button>
          </div>
        } />

      <div className="mb-5 flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" value={refInput} onChange={(e) => setRefInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') goReference() }}
            placeholder="Ir para referência: João 3.16, Sl 23.1-6, Rm 8.28..." />
        </div>
        <Button className="gold" onClick={goReference}>Ir</Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4 card-shadow">
            <Label htmlFor="bible-book">Livro</Label>
            <Select value={String(bookNumber)} onValueChange={(v) => navigate(Number(v), 1)}>
              <SelectTrigger id="bible-book" className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__at" disabled>Antigo Testamento</SelectItem>
                {BIBLE_BOOKS.filter((b) => b.testament === 'AT').map((b) => <SelectItem key={b.n} value={String(b.n)}>{b.name}</SelectItem>)}
                <SelectItem value="__nt" disabled>Novo Testamento</SelectItem>
                {BIBLE_BOOKS.filter((b) => b.testament === 'NT').map((b) => <SelectItem key={b.n} value={String(b.n)}>{b.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="mt-4 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Capítulos</span>
              <Badge variant="outline">{book.chapters}</Badge>
            </div>
            <div className="mt-2 grid max-h-[360px] grid-cols-6 gap-1 overflow-y-auto sm:grid-cols-8 lg:grid-cols-5">
              {Array.from({ length: book.chapters }, (_, i) => i + 1).map((c) => (
                <button key={c} type="button" onClick={() => navigate(bookNumber, c)}
                  className={cn('rounded-md py-1.5 text-center text-xs font-medium transition-colors',
                    c === chapter ? 'bg-gold font-bold text-navy' : 'hover:bg-accent')}>
                  {c}
                </button>
              ))}
            </div>
            <div className="mt-4 flex gap-1.5">
              <Button variant="outline" size="sm" className="flex-1" disabled={bookNumber === 1 && chapter === 1}
                onClick={() => chapter > 1 ? navigate(bookNumber, chapter - 1) : navigate(bookNumber - 1, BIBLE_BOOKS[bookNumber - 2]?.chapters ?? 1)}>
                <ChevronLeft className="h-3.5 w-3.5" /> Anterior
              </Button>
              <Button variant="outline" size="sm" className="flex-1" disabled={bookNumber === 66 && chapter === book.chapters}
                onClick={() => chapter < book.chapters ? navigate(bookNumber, chapter + 1) : navigate(bookNumber + 1, 1)}>
                Próximo <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </aside>

        <section className="min-w-0">
          <div className="rounded-xl border border-border bg-card p-5 card-shadow sm:p-7">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
              <h2 className="font-serif text-2xl font-bold text-navy dark:text-gold">{currentRefBase}</h2>
              <Badge variant="gold">{bible?.translation ?? 'ARC'}</Badge>
            </div>
            {loading ? (
              <div className="space-y-3">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-5 w-full" />)}</div>
            ) : verses.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Capítulo não disponível no texto carregado.</p>
            ) : (
              <div className="space-y-1">
                {verses.map((text, i) => {
                  const verse = i + 1
                  const ref = `${currentRefBase}.${verse}`
                  const hasNote = notes.some((n) => n.reference === ref)
                  const bookmarked = isBookmarked(verse)
                  return (
                    <div key={verse} id={`verse-${verse}`}
                      className={cn('group flex items-start gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-accent/60',
                        focusVerse === verse && 'bg-accent')}>
                      <sup className="w-6 shrink-0 pt-1 text-right text-[11px] font-bold text-gold">{verse}</sup>
                      <p className="min-w-0 flex-1 font-serif text-[15px] leading-relaxed sm:text-base">{text}</p>
                      <div className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <button type="button" onClick={() => toggleBookmark(verse)} title="Marcar versículo"
                          className={cn('rounded p-1 hover:bg-background', bookmarked ? 'text-gold' : 'text-muted-foreground')}>
                          <Bookmark className={cn('h-3.5 w-3.5', bookmarked && 'fill-current')} />
                        </button>
                        <button type="button" onClick={() => openNotes(ref)} title="Anotar versículo"
                          className={cn('rounded p-1 hover:bg-background', hasNote ? 'text-gold' : 'text-muted-foreground')}>
                          <NotebookPen className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {panelOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={() => setPanelOpen(false)}>
          <aside className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-border bg-card p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-base font-semibold"><Star className="mr-2 inline h-4 w-4 text-gold" />Marcadores e anotações</h2>
              <Button variant="ghost" size="icon-sm" onClick={() => setPanelOpen(false)} aria-label="Fechar painel"><X className="h-4 w-4" /></Button>
            </div>

            <form onSubmit={saveNote} className="mb-6 space-y-3 rounded-xl border border-border bg-muted/30 p-4">
              <h3 className="text-sm font-semibold">Nova anotação</h3>
              <div className="space-y-1.5"><Label htmlFor="note-ref">Referência *</Label>
                <Input id="note-ref" value={noteReference} onChange={(e) => setNoteReference(e.target.value)} placeholder="Ex.: João 3.16" required /></div>
              <div className="space-y-1.5"><Label htmlFor="note-text">Conteúdo *</Label>
                <Textarea id="note-text" className="min-h-[90px]" value={noteContent} onChange={(e) => setNoteContent(e.target.value)} placeholder="Escreva sua reflexão ou explicação..." required /></div>
              <div className="space-y-1.5"><Label>Vincular a sermão</Label>
                <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={noteSermonId} onChange={(e) => setNoteSermonId(e.target.value)}>
                  <option value="">Nenhum</option>
                  {sermons.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                </select>
              </div>
              <Button type="submit" className="gold w-full" disabled={savingNote}>
                {savingNote ? <Loader2 className="h-4 w-4 animate-spin" /> : <NotebookPen className="h-4 w-4" />} Salvar anotação
              </Button>
            </form>

            <div className="mb-6">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Marcadores ({bookmarks.length})</h3>
              {bookmarks.length === 0 ? <p className="text-xs text-muted-foreground">Nenhum marcador salvo.</p> : (
                <div className="space-y-1.5">
                  {bookmarks.map((b) => {
                    const parsed = parseReference(b.reference)
                    return (
                      <div key={b.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs">
                        <button type="button" className="flex flex-1 items-center gap-1.5 text-left font-medium hover:text-gold"
                          onClick={() => { if (parsed) { navigate(parsed.book.n, parsed.chapter, parsed.verseStart); setPanelOpen(false) } }}>
                          <Bookmark className="h-3.5 w-3.5 fill-current text-gold" /> {b.reference}
                        </button>
                        {b.id.startsWith('temp-') ? (
                          <span className="text-[10px] text-muted-foreground">Salvando...</span>
                        ) : (
                          <Button variant="ghost" size="icon-sm" onClick={() => deleteBookmark(b.id)} aria-label="Remover marcador"><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Anotações ({notes.length})</h3>
              {notes.length === 0 ? <p className="text-xs text-muted-foreground">Nenhuma anotação salva.</p> : (
                <div className="space-y-2">
                  {notes.map((n) => {
                    const parsed = parseReference(n.reference)
                    return (
                      <div key={n.id} className="rounded-lg border border-border p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <button type="button" className="font-semibold text-gold hover:underline"
                            onClick={() => { if (parsed) { navigate(parsed.book.n, parsed.chapter, parsed.verseStart); setPanelOpen(false) } }}>
                            {n.reference}
                          </button>
                          <Button variant="ghost" size="icon-sm" onClick={() => deleteNote(n.id)} aria-label="Remover anotação"><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
                        </div>
                        <p className="mt-1.5 whitespace-pre-line text-muted-foreground">{n.content}</p>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            {notesForChapter.length > 0 && <p className="mt-4 text-[11px] text-muted-foreground">{notesForChapter.length} anotação(ões) neste capítulo.</p>}
          </aside>
        </div>
      )}
    </div>
  )
}

export default function BiblePage() {
  return (
    <React.Suspense fallback={<div className="mx-auto max-w-[1400px] p-6"><Skeleton className="h-10 w-64" /><Skeleton className="mt-6 h-96 w-full rounded-xl" /></div>}>
      <BibleContent />
    </React.Suspense>
  )
}
