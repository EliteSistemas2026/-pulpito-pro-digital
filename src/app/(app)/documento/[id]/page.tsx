'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import {
  ArrowLeft, BookOpen, Bookmark, ChevronLeft, ChevronRight, Download, FileText,
  Highlighter, Loader2, MessageSquare, Minus, Plus, Printer, Search, Star,
  StickyNote, Trash2, X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/input'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { apiDelete, apiGet, apiPatch, apiPost, ApiClientError, downloadFile, saveBlob } from '@/lib/client/api'
import { cn, formatBytes } from '@/lib/utils'
import { htmlToJson, jsonToHtml, type TipTapNode } from '@/lib/documents/tiptap-utils'
import { extractPdfText, exportAnnotatedPdf } from '@/lib/documents/pdf-utils'
import type { DocumentAnnotationRecord, DocumentRecord, SermonRecord } from '@/lib/types'

interface TextItem {
  str: string
  transform: number[]
  width: number
  height: number
}
interface PageText {
  items: TextItem[]
  fullText: string
}
interface HighlightRect { x: number; y: number; width: number; height: number }

const ANNOTATION_COLORS = ['#FDE047', '#86EFAC', '#93C5FD', '#F9A8D4', '#FDBA74']

export default function DocumentViewerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params)
  const router = useRouter()
  const [doc, setDoc] = React.useState<DocumentRecord | null>(null)
  const [annotations, setAnnotations] = React.useState<DocumentAnnotationRecord[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [numPages, setNumPages] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [zoom, setZoom] = React.useState(1.2)
  const [pageTexts, setPageTexts] = React.useState<Record<number, PageText>>({})
  const [search, setSearch] = React.useState('')
  const [selectedRects, setSelectedRects] = React.useState<HighlightRect[]>([])
  const [annotDialog, setAnnotDialog] = React.useState<null | { type: 'HIGHLIGHT' | 'NOTE' | 'BOOKMARK' | 'MARK' }>(null)
  const [annotColor, setAnnotColor] = React.useState(ANNOTATION_COLORS[0])
  const [annotComment, setAnnotComment] = React.useState('')
  const [showThumbs, setShowThumbs] = React.useState(false)
  const [converting, setConverting] = React.useState(false)
  const [exporting, setExporting] = React.useState(false)

  const fileBytes = React.useRef<Uint8Array | null>(null)
  const pdfRef = React.useRef<PDFDocumentProxy | null>(null)
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null)
  const pageLayerRef = React.useRef<HTMLDivElement | null>(null)
  const [pageSize, setPageSize] = React.useState({ width: 600, height: 800 })

  const loadData = React.useCallback(async () => {
    try {
      const [d, a] = await Promise.all([
        apiGet<{ document: DocumentRecord }>(`/api/documents/${id}`),
        apiGet<{ annotations: DocumentAnnotationRecord[] }>(`/api/documents/${id}/annotations`),
      ])
      setDoc(d.document)
      setAnnotations(a.annotations)
      setPage(Math.max(1, d.document.currentPage || 1))
    } catch (error) {
      setError(error instanceof ApiClientError ? error.message : 'Documento não encontrado.')
    } finally {
      setLoading(false)
    }
  }, [id])

  React.useEffect(() => {
    void (async () => { await loadData() })()
  }, [loadData])

  const docId = doc?.id
  const docKind = doc?.kind

  // Carrega o PDF e extrai o texto de todas as páginas para busca e seleção.
  React.useEffect(() => {
    if (docKind !== 'PDF') return
    let cancelled = false
    const load = async () => {
      try {
        const response = await fetch(`/api/documents/${id}/file`, { credentials: 'same-origin' })
        if (!response.ok) throw new Error('Não foi possível carregar o arquivo PDF.')
        const bytes = new Uint8Array(await response.arrayBuffer())
        if (cancelled) return
        fileBytes.current = bytes
        const pdfjs = await import('pdfjs-dist')
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise
        if (cancelled) { await pdf.destroy(); return }
        pdfRef.current = pdf
        setNumPages(pdf.numPages)
        const texts: Record<number, PageText> = {}
        for (let n = 1; n <= pdf.numPages; n++) {
          const p = await pdf.getPage(n)
          const content = await p.getTextContent()
          const items: TextItem[] = []
          for (const item of content.items) {
            if ('str' in item && item.str) {
              items.push({ str: item.str, transform: item.transform as number[], width: item.width ?? 0, height: item.height ?? 12 })
            }
          }
          texts[n] = { items, fullText: items.map((i) => i.str).join(' ') }
        }
        if (!cancelled) setPageTexts(texts)
      } catch (error) {
        if (!cancelled) setError(error instanceof Error ? error.message : 'Falha ao abrir o PDF.')
      }
    }
    load()
    return () => { cancelled = true }
  }, [docKind, id])

  // Renderiza a página atual no canvas.
  React.useEffect(() => {
    if (docKind !== 'PDF' || !pdfRef.current) return
    let cancelled = false
    let renderTask: { cancel: () => void } | null = null
    const render = async () => {
      const pdf = pdfRef.current
      if (cancelled || !pdf) return
      const p = await pdf.getPage(page)
      if (cancelled) return
      const base = p.getViewport({ scale: 1 })
      const viewport = p.getViewport({ scale: zoom })
      setPageSize({ width: viewport.width, height: viewport.height })
      const canvas = canvasRef.current
      if (!canvas) return
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(viewport.width * ratio)
      canvas.height = Math.floor(viewport.height * ratio)
      canvas.style.width = `${viewport.width}px`
      canvas.style.height = `${viewport.height}px`
      const context = canvas.getContext('2d')
      if (!context) return
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      renderTask = p.render({ canvas, canvasContext: context, viewport }) as unknown as { cancel: () => void }
      try { await (renderTask as unknown as Promise<void>) } catch { /* cancelado */ }
      void base
    }
    render()
    return () => { cancelled = true; try { renderTask?.cancel() } catch { /* noop */ } }
  }, [page, zoom, docKind, numPages])

  // Persiste página atual e progresso de leitura.
  React.useEffect(() => {
    if (!docId || numPages < 1) return
    apiPatch(`/api/documents/${docId}`, { currentPage: page }).catch(() => undefined)
    apiPost('/api/reading-progress', { targetType: 'DOCUMENT', targetId: docId, progressPercent: Math.round((page / numPages) * 100), pageNumber: page }).catch(() => undefined)
  }, [page, numPages, docId])

  // Busca em todo o texto extraído.
  const searchMatches = React.useMemo(() => {
    if (!search.trim()) return []
    const needle = search.trim().toLowerCase()
    const matches: Array<{ page: number; rect: HighlightRect }> = []
    const scale = zoom
    for (const [pageNum, text] of Object.entries(pageTexts)) {
      for (const item of text.items) {
        if (item.str.toLowerCase().includes(needle)) {
          const [x, y] = pdfViewportPoint(item.transform, scale)
          matches.push({ page: Number(pageNum), rect: { x, y: y - item.height * scale * 0.85, width: Math.max(item.width * scale * (needle.length / Math.max(item.str.length, 1)), 18), height: item.height * scale * 1.1 } })
        }
      }
    }
    return matches
  }, [search, pageTexts, zoom])

  const onTextMouseUp = () => {
    const layer = pageLayerRef.current
    const selection = window.getSelection()
    if (!layer || !selection || selection.isCollapsed || selection.rangeCount === 0) return
    const layerRect = layer.getBoundingClientRect()
    const rects: HighlightRect[] = []
    for (let i = 0; i < selection.rangeCount; i++) {
      for (const r of Array.from(selection.getRangeAt(i).getClientRects())) {
        if (r.width < 2 || r.height < 2) continue
        rects.push({ x: r.left - layerRect.left, y: r.top - layerRect.top, width: r.width, height: r.height })
      }
    }
    if (rects.length) setSelectedRects(rects)
  }

  const saveAnnotation = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!annotDialog) return
    try {
      await apiPost(`/api/documents/${id}/annotations`, {
        type: annotDialog.type,
        page,
        color: annotColor,
        rects: annotDialog.type === 'HIGHLIGHT' ? selectedRects : undefined,
        comment: annotComment.trim() || undefined,
        text: window.getSelection()?.toString().slice(0, 4000) || undefined,
      })
      const { annotations: list } = await apiGet<{ annotations: DocumentAnnotationRecord[] }>(`/api/documents/${id}/annotations`)
      setAnnotations(list)
      setSelectedRects([])
      setAnnotComment('')
      setAnnotDialog(null)
      window.getSelection()?.removeAllRanges()
      toast.success('Anotação salva.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao salvar anotação.')
    }
  }

  const deleteAnnotation = async (annotationId: string) => {
    try {
      await apiDelete(`/api/documents/${id}/annotations?id=${annotationId}`)
      setAnnotations((prev) => prev.filter((a) => a.id !== annotationId))
      toast.success('Anotação removida.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao remover anotação.')
    }
  }

  const exportAnnotated = async () => {
    if (!fileBytes.current) return
    setExporting(true)
    try {
      const blob = await exportAnnotatedPdf(fileBytes.current, annotations.map((a) => ({
        type: a.type as 'HIGHLIGHT' | 'NOTE' | 'BOOKMARK' | 'MARK',
        page: a.page, color: a.color, text: a.text, rects: a.rects, comment: a.comment,
      })))
      saveBlob(blob, `${(doc?.name ?? 'documento').replace(/\.pdf$/i, '')}-anotado.pdf`)
      toast.success('PDF com anotações exportado.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível exportar o PDF anotado.')
    } finally {
      setExporting(false)
    }
  }

  const convertToSermon = async () => {
    if (!doc) return
    setConverting(true)
    try {
      let content: unknown = doc.content ?? { type: 'doc', content: [{ type: 'paragraph' }] }
      let plainText = doc.plainText ?? ''
      if (doc.kind === 'PDF' && fileBytes.current) {
        toast.info('Extraindo texto do PDF...')
        plainText = await extractPdfText(fileBytes.current, (p, total) => {
          if (p % 5 === 0 || p === total) toast.info(`Lendo página ${p} de ${total}...`, { id: 'pdf-extract' })
        })
        content = htmlToJson(plainText.replace(/\r?\n/g, '<br />'))
      }
      const { sermon } = await apiPost<{ sermon: SermonRecord }>('/api/sermons', {
        title: doc.name.replace(/\.(docx|pdf|png|jpe?g|webp)$/i, ''),
        content: content as Record<string, unknown>,
        plainText,
        sourceDocumentId: doc.id,
      })
      toast.success('Sermão criado a partir do documento!')
      router.push(`/sermon/${sermon.id}`)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível converter o documento.')
    } finally {
      setConverting(false)
    }
  }

  if (loading) return <div className="space-y-4 p-6"><Skeleton className="h-12 w-1/2" /><Skeleton className="h-[70vh] w-full" /></div>
  if (error || !doc) return (
    <div className="flex flex-col items-center justify-center gap-4 p-16 text-center">
      <FileText className="h-12 w-12 text-muted-foreground" />
      <h1 className="text-xl font-semibold">{error ?? 'Documento não encontrado'}</h1>
      <Button asChild><Link href="/documentos">Voltar aos documentos</Link></Button>
    </div>
  )

  const pageAnnotations = annotations.filter((a) => a.page === page)
  const currentMatches = searchMatches.filter((m) => m.page === page)
  const currentText = pageTexts[page]?.fullText ?? ''

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col bg-background">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-3 py-2 sm:px-5">
        <Button variant="ghost" size="icon-sm" asChild title="Voltar"><Link href="/documentos"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold" title={doc.name}>{doc.name}</p>
          <p className="text-[11px] text-muted-foreground">{formatBytes(doc.sizeBytes)} · {doc.kind}{numPages ? ` · ${numPages} páginas` : ''}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="ghost" size="icon-sm" onClick={() => apiPatch(`/api/documents/${id}`, { isFavorite: !doc.isFavorite }).then(loadData)} title="Favoritar"><Star className={cn('h-4 w-4', doc.isFavorite && 'fill-gold text-gold')} /></Button>
          <Button variant="outline" size="sm" onClick={convertToSermon} disabled={converting}><BookOpen className="h-4 w-4" />{converting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Converter em sermão'}</Button>
          <Button variant="outline" size="sm" onClick={() => downloadFile(`/api/documents/${id}/file?download=1`, doc.name).catch(() => toast.error('Não foi possível baixar o arquivo.'))}><Download className="h-4 w-4" /><span className="hidden sm:inline">Baixar</span></Button>
          {doc.kind === 'PDF' && (
            <>
              <Button variant="outline" size="sm" onClick={exportAnnotated} disabled={exporting || annotations.length === 0}><Highlighter className="h-4 w-4" /><span className="hidden lg:inline">Exportar anotado</span></Button>
              <Button variant="outline" size="icon-sm" onClick={() => window.print()} title="Imprimir"><Printer className="h-4 w-4" /></Button>
            </>
          )}
        </div>
      </div>

      {doc.kind === 'PDF' ? (
        <>
          {/* Barra de ferramentas PDF */}
          <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card/70 px-3 py-1.5 no-print sm:px-5">
            <Button variant="ghost" size="icon-sm" onClick={() => setShowThumbs((v) => !v)} title="Miniaturas"><FileText className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon-sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} title="Página anterior"><ChevronLeft className="h-4 w-4" /></Button>
            <span className="min-w-[74px] text-center text-xs font-medium"><Input type="number" min={1} max={numPages || 1} value={page} onChange={(e) => setPage(Math.min(numPages || 1, Math.max(1, Number(e.target.value) || 1)))} className="h-7 w-14 px-1 text-center text-xs" /> / {numPages}</span>
            <Button variant="ghost" size="icon-sm" onClick={() => setPage((p) => Math.min(numPages, p + 1))} disabled={page >= numPages} title="Próxima página"><ChevronRight className="h-4 w-4" /></Button>
            <span className="mx-1 h-5 w-px bg-border" />
            <Button variant="ghost" size="icon-sm" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))} title="Diminuir zoom"><Minus className="h-4 w-4" /></Button>
            <span className="w-12 text-center text-xs">{Math.round(zoom * 100)}%</span>
            <Button variant="ghost" size="icon-sm" onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(2)))} title="Aumentar zoom"><Plus className="h-4 w-4" /></Button>
            <span className="mx-1 h-5 w-px bg-border" />
            <div className="relative w-44">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-8 pl-7 text-xs" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar no PDF..." />
            </div>
            {search && <span className="text-xs text-muted-foreground">{searchMatches.length} resultado(s){searchMatches[0] ? ` · pág. ${searchMatches[0].page}` : ''}</span>}
            <div className="ml-auto flex items-center gap-1">
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => { setSelectedRects([]); setAnnotDialog({ type: 'HIGHLIGHT' }) }}><Highlighter className="h-3.5 w-3.5 text-gold" /> Destacar</Button>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setAnnotDialog({ type: 'NOTE' })}><StickyNote className="h-3.5 w-3.5" /> Nota</Button>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setAnnotDialog({ type: 'BOOKMARK' })}><Bookmark className="h-3.5 w-3.5" />Marcador</Button>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 overflow-hidden">
            {showThumbs && (
              <aside className="hidden w-40 shrink-0 overflow-y-auto border-r border-border bg-muted/40 p-3 no-print sm:block">
                {Array.from({ length: numPages }, (_, i) => i + 1).map((n) => (
                  <button key={n} type="button" onClick={() => setPage(n)}
                    className={cn('mb-3 block w-full rounded-lg border p-1.5 text-center transition-colors', page === n ? 'border-gold bg-accent' : 'border-border hover:border-gold/50')}>
                    <Thumbnail pdfRef={pdfRef} pageNumber={n} />
                    <span className="mt-1 block text-[11px] text-muted-foreground">Página {n}</span>
                  </button>
                ))}
              </aside>
            )}
            <div className="flex-1 overflow-auto bg-[#E8ECF2] p-4 dark:bg-[#050B16]">
              <div ref={pageLayerRef} className="relative mx-auto shadow-2xl" style={{ width: pageSize.width, height: pageSize.height }}>
                <canvas ref={canvasRef} className="block" />
                {/* Camada de texto selecionável */}
                <div className="absolute inset-0" onMouseUp={onTextMouseUp}>
                  {(pageTexts[page]?.items ?? []).map((item, index) => {
                    const [x, y] = pdfViewportPoint(item.transform, zoom)
                    return (
                      <span key={index} className="absolute select-text text-transparent whitespace-pre"
                        style={{ left: x, top: y - item.height * zoom, fontSize: item.height * zoom, fontFamily: 'sans-serif', lineHeight: 1 }}>
                        {item.str}
                      </span>
                    )
                  })}
                </div>
                {/* Destaques salvos */}
                {pageAnnotations.filter((a) => a.type === 'HIGHLIGHT' && Array.isArray(a.rects)).flatMap((a) =>
                  (a.rects as HighlightRect[]).map((rect, i) => (
                    <div key={`${a.id}-${i}`} className="pointer-events-none absolute rounded-[2px]"
                      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, background: a.color, opacity: 0.35 }} />
                  )),
                )}
                {/* Seleção atual */}
                {selectedRects.map((rect, i) => (
                  <div key={`sel-${i}`} className="pointer-events-none absolute rounded-[2px] border border-gold"
                    style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, background: 'rgba(201,162,39,0.28)' }} />
                ))}
                {/* Resultados da busca */}
                {currentMatches.map((m, i) => (
                  <div key={`match-${i}`} className="pointer-events-none absolute rounded-[2px] bg-amber-400/50 ring-1 ring-amber-600"
                    style={{ left: m.rect.x, top: m.rect.y, width: m.rect.width, height: m.rect.height }} />
                ))}
                {/* Marcadores / notas na margem */}
                {pageAnnotations.filter((a) => a.type !== 'HIGHLIGHT').map((a) => (
                  <div key={a.id} className="absolute -right-7 flex items-center gap-1" style={{ top: 20 }}>
                    <span className="h-4 w-4 rounded-sm shadow" style={{ background: a.color }} title={a.comment ?? a.type} />
                  </div>
                ))}
              </div>
            </div>
            {/* Painel de anotações da página */}
            <aside className="hidden w-64 shrink-0 overflow-y-auto border-l border-border bg-card p-3 xl:block no-print">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Anotações nesta página ({pageAnnotations.length})</h3>
              {pageAnnotations.length === 0 && <p className="text-xs text-muted-foreground">Selecione um texto e clique em “Destacar”, ou adicione uma nota.</p>}
              <div className="space-y-2">
                {pageAnnotations.map((a) => (
                  <div key={a.id} className="rounded-lg border border-border p-2.5 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: a.color }} />
                      <span className="font-medium">{a.type === 'HIGHLIGHT' ? 'Destaque' : a.type === 'NOTE' ? 'Nota' : a.type === 'BOOKMARK' ? 'Marcador' : 'Marcação'}</span>
                      <button type="button" onClick={() => deleteAnnotation(a.id)} className="ml-auto text-muted-foreground hover:text-destructive" title="Excluir"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                    {a.text && <p className="mt-1.5 line-clamp-3 italic text-muted-foreground">“{a.text}”</p>}
                    {a.comment && <p className="mt-1.5 whitespace-pre-line">{a.comment}</p>}
                  </div>
                ))}
              </div>
              {currentText && <p className="mt-5 border-t border-border pt-3 text-[11px] text-muted-foreground">Texto extraído: {currentText.slice(0, 180)}…</p>}
            </aside>
          </div>

          <Dialog open={Boolean(annotDialog)} onOpenChange={(open) => !open && setAnnotDialog(null)}>
            <DialogContent className="max-w-md">
              <DialogHeader><DialogTitle>{annotDialog?.type === 'HIGHLIGHT' ? 'Destacar texto' : annotDialog?.type === 'NOTE' ? 'Adicionar nota' : 'Adicionar marcador'}</DialogTitle>
                <DialogDescription>Página {page} · {selectedRects.length ? `${selectedRects.length} área(s) selecionada(s)` : 'sem área de texto selecionada'}</DialogDescription></DialogHeader>
              <form onSubmit={saveAnnotation} className="space-y-3">
                <div><Label>Cor</Label><div className="mt-2 flex gap-2">{ANNOTATION_COLORS.map((c) => (
                  <button key={c} type="button" onClick={() => setAnnotColor(c)} className={cn('h-7 w-7 rounded-full border-2', annotColor === c ? 'border-foreground' : 'border-transparent')} style={{ background: c }} />
                ))}</div></div>
                <div className="space-y-1.5"><Label htmlFor="annot-comment">Comentário</Label><Textarea id="annot-comment" value={annotComment} onChange={(e) => setAnnotComment(e.target.value)} placeholder="Sua observação..." /></div>
                <DialogFooter><Button type="button" variant="outline" onClick={() => setAnnotDialog(null)}>Cancelar</Button><Button type="submit">Salvar anotação</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </>
      ) : (
        <div className="flex-1 overflow-auto p-6">
          <div className="mx-auto max-w-3xl rounded-xl border border-border bg-card p-8 card-shadow">
            {doc.kind === 'IMAGEM' ? (
              <img src={`/api/documents/${id}/file`} alt={doc.name} className="mx-auto max-w-full rounded-lg" />
            ) : doc.content ? (
              <div className="sermon-prose" dangerouslySetInnerHTML={{ __html: jsonToHtml(doc.content as unknown as TipTapNode) }} />
            ) : (
              <div className="py-12 text-center text-sm text-muted-foreground">Pré-visualização indisponível para este formato. Use o botão “Baixar” para abrir o arquivo original.</div>
            )}
            {annotations.length > 0 && (
              <div className="mt-8 border-t border-border pt-4">
                <h3 className="mb-2 text-sm font-semibold">Anotações ({annotations.length})</h3>
                <div className="space-y-2">
                  {annotations.map((a) => (
                    <div key={a.id} className="flex items-start gap-2 rounded-lg border border-border p-2.5 text-xs">
                      <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                      <span className="flex-1">{a.comment || a.text}</span>
                      <button type="button" onClick={() => deleteAnnotation(a.id)} className="text-muted-foreground hover:text-destructive"><X className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-4">
              <Button variant="outline" size="sm" onClick={() => setAnnotDialog({ type: 'NOTE' })}><StickyNote className="h-4 w-4" /> Nova anotação</Button>
              <Badge variant="gold">Clique em “Converter em sermão” para editar este conteúdo</Badge>
            </div>
          </div>
          <Dialog open={Boolean(annotDialog)} onOpenChange={(open) => !open && setAnnotDialog(null)}>
            <DialogContent className="max-w-md">
              <DialogHeader><DialogTitle>Nova anotação</DialogTitle></DialogHeader>
              <form onSubmit={saveAnnotation} className="space-y-3">
                <Textarea value={annotComment} onChange={(e) => setAnnotComment(e.target.value)} placeholder="Escreva sua anotação..." required />
                <DialogFooter><Button type="button" variant="outline" onClick={() => setAnnotDialog(null)}>Cancelar</Button><Button type="submit">Salvar</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </div>
  )
}

function pdfViewportPoint(transform: number[], scale: number): [number, number] {
  return [transform[4] * scale, transform[5] * scale]
}

function Thumbnail({ pdfRef, pageNumber }: { pdfRef: React.MutableRefObject<PDFDocumentProxy | null>; pageNumber: number }) {
  const ref = React.useRef<HTMLCanvasElement | null>(null)
  React.useEffect(() => {
    let cancelled = false
    const run = async () => {
      const pdf = pdfRef.current
      if (!pdf) return
      const p = await pdf.getPage(pageNumber)
      const viewport = p.getViewport({ scale: 0.2 })
      const canvas = ref.current
      if (!canvas || cancelled) return
      canvas.width = viewport.width
      canvas.height = viewport.height
      await p.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }) as unknown as Promise<void>
    }
    run().catch(() => undefined)
    return () => { cancelled = true }
  }, [pageNumber, pdfRef])
  return <canvas ref={ref} className="mx-auto max-w-full rounded shadow-sm" />
}
