'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  BookOpen, Copy, File, FileImage, FileText, MoreHorizontal,
  Search, Star, Trash2, Upload, X, Loader2, Download, ArrowRight,
} from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/page-header'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { apiDelete, apiGet, apiPatch, apiPost, ApiClientError, downloadFile } from '@/lib/client/api'
import { cn, formatBytes, relativeDate } from '@/lib/utils'
import type { DocumentKind, DocumentRecord, FolderRecord, SermonRecord } from '@/lib/types'

const KIND_LABEL: Record<DocumentKind, string> = { DOCX: 'Word', PDF: 'PDF', IMAGEM: 'Imagem', OUTRO: 'Outro' }

export default function DocumentsPage() {
  const router = useRouter()
  const [documents, setDocuments] = React.useState<DocumentRecord[]>([])
  const [folders, setFolders] = React.useState<FolderRecord[]>([])
  const [loading, setLoading] = React.useState(true)
  const [query, setQuery] = React.useState('')
  const [kindFilter, setKindFilter] = React.useState<string>('')
  const [folderFilter, setFolderFilter] = React.useState<string>('')
  const [dragOver, setDragOver] = React.useState(false)
  const [uploading, setUploading] = React.useState<{ name: string; progress: number } | null>(null)
  const [uploadFolderId, setUploadFolderId] = React.useState<string>('')
  const [confirmDelete, setConfirmDelete] = React.useState<DocumentRecord | null>(null)
  const xhrRef = React.useRef<XMLHttpRequest | null>(null)
  const inputRef = React.useRef<HTMLInputElement | null>(null)

  const refresh = React.useCallback(async () => {
    try {
      const [d, f] = await Promise.all([
        apiGet<{ documents: DocumentRecord[] }>('/api/documents'),
        apiGet<{ folders: FolderRecord[] }>('/api/folders?todas=1'),
      ])
      setDocuments(d.documents)
      setFolders(f.folders)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao carregar documentos.')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void (async () => { await refresh() })()
  }, [refresh])

  const uploadFile = (file: File) => {
    const maxBytes = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 50) * 1024 * 1024
    if (file.size > maxBytes) { toast.error(`Arquivo excede o limite de ${Math.round(maxBytes / 1024 / 1024)} MB.`); return }
    const allowed = /\.(docx|pdf|png|jpe?g|webp)$/i
    if (!allowed.test(file.name)) { toast.error('Formato não permitido. Envie DOCX, PDF, PNG, JPG ou WEBP.'); return }
    const form = new FormData()
    form.append('arquivo', file)
    if (uploadFolderId) form.append('pastaId', uploadFolderId)
    const xhr = new XMLHttpRequest()
    xhrRef.current = xhr
    setUploading({ name: file.name, progress: 0 })
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) setUploading({ name: file.name, progress: Math.round((event.loaded / event.total) * 100) })
    }
    xhr.onload = () => {
      setUploading(null)
      xhrRef.current = null
      try {
        const data = JSON.parse(xhr.responseText)
        if (xhr.status >= 200 && xhr.status < 300) {
          toast.success(data.document?.importWarnings?.length ? `Arquivo enviado com avisos: ${data.document.importWarnings[0]}` : 'Documento enviado com sucesso.')
          refresh()
        } else toast.error(data.error ?? `Falha no envio (${xhr.status}).`)
      } catch {
        toast.error(`Falha no envio (${xhr.status}).`)
      }
    }
    xhr.onerror = () => { setUploading(null); xhrRef.current = null; toast.error('Falha de conexão durante o envio.') }
    xhr.onabort = () => { setUploading(null); xhrRef.current = null; toast.info('Envio cancelado.') }
    xhr.open('POST', '/api/documents')
    xhr.withCredentials = true
    xhr.send(form)
  }

  const cancelUpload = () => xhrRef.current?.abort()

  const convertToSermon = async (doc: DocumentRecord) => {
    try {
      const title = doc.name.replace(/\.(docx|pdf|png|jpe?g|webp)$/i, '')
      const { sermon } = await apiPost<{ sermon: SermonRecord }>('/api/sermons', {
        title,
        content: (doc.content as Record<string, unknown>) ?? { type: 'doc', content: [{ type: 'paragraph' }] },
        plainText: doc.plainText ?? '',
        sourceDocumentId: doc.id,
      })
      toast.success('Sermão criado a partir do documento.')
      router.push(`/sermon/${sermon.id}`)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível converter o documento.')
    }
  }

  const filtered = documents.filter((doc) => {
    if (kindFilter && doc.kind !== kindFilter) return false
    if (folderFilter && doc.folderId !== folderFilter) return false
    const q = query.trim().toLowerCase()
    return !q || [doc.name, doc.plainText].some((v) => (v ?? '').toLowerCase().includes(q))
  })

  return (
    <div className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Documentos"
        description="Envie PDFs, DOCX e imagens para anotar, pesquisar e converter em sermões."
        actions={<Button className="gold" onClick={() => inputRef.current?.click()}><Upload className="h-4 w-4" /> Enviar arquivo</Button>}
      />
      <input ref={inputRef} type="file" accept=".docx,.pdf,.png,.jpg,.jpeg,.webp" className="hidden"
        onChange={(e) => { const file = e.target.files?.[0]; if (file) uploadFile(file); e.target.value = '' }} />

      {/* Área de upload */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault(); setDragOver(false)
          const file = e.dataTransfer.files?.[0]
          if (file) uploadFile(file)
        }}
        className={cn('mb-6 flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-7 text-center transition-colors',
          dragOver ? 'border-gold bg-accent/60' : 'border-border bg-card/60')}>
        <Upload className="h-8 w-8 text-gold" />
        <p className="mt-2 text-sm font-medium">Arraste um arquivo aqui ou clique para enviar</p>
        <p className="mt-1 text-xs text-muted-foreground">DOCX, PDF, PNG, JPG ou WEBP · até 50 MB · armazenamento privado por conta</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()}>Selecionar arquivo</Button>
          <Select value={uploadFolderId || '__root'} onValueChange={(v) => setUploadFolderId(v === '__root' ? '' : v)}>
            <SelectTrigger className="h-8 w-[170px] text-xs"><SelectValue placeholder="Pasta" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__root">Sem pasta</SelectItem>
              {folders.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {uploading && (
          <div className="mt-4 w-full max-w-md rounded-lg border border-border bg-card p-3 text-left">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin text-gold" /><span className="truncate">{uploading.name}</span></span>
              <div className="flex items-center gap-2"><span>{uploading.progress}%</span><Button variant="ghost" size="icon-sm" onClick={cancelUpload} title="Cancelar envio"><X className="h-3.5 w-3.5" /></Button></div>
            </div>
            <Progress value={uploading.progress} className="mt-2 h-1.5" />
          </div>
        )}
      </div>

      {/* Filtros */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome ou conteúdo..." />
        </div>
        <Select value={kindFilter || '__all'} onValueChange={(v) => setKindFilter(v === '__all' ? '' : v)}>
          <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="__all">Todos os tipos</SelectItem>{Object.entries(KIND_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={folderFilter || '__all'} onValueChange={(v) => setFolderFilter(v === '__all' ? '' : v)}>
          <SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="__all">Todas as pastas</SelectItem>{folders.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-40 rounded-xl" />)}</div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={FileText} title="Nenhum documento" description="Envie seus arquivos para estudar, anotar e converter em sermões." action={<Button onClick={() => inputRef.current?.click()}><Upload className="h-4 w-4" /> Enviar arquivo</Button>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((doc) => {
            const Icon = doc.kind === 'PDF' ? FileText : doc.kind === 'IMAGEM' ? FileImage : File
            return (
              <Card key={doc.id} className="flex flex-col p-4 transition-all hover:border-gold/60">
                <div className="flex items-start justify-between">
                  <div className={cn('flex h-11 w-11 items-center justify-center rounded-lg', doc.kind === 'PDF' ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300' : 'bg-navy/10 text-navy dark:bg-gold/10 dark:text-gold')}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon-sm" onClick={() => apiPatch(`/api/documents/${doc.id}`, { isFavorite: !doc.isFavorite }).then(refresh)} title="Favoritar">
                      <Star className={cn('h-4 w-4', doc.isFavorite && 'fill-gold text-gold')} />
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Opções"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => router.push(`/documento/${doc.id}`)}><FileText /> Abrir visualizador</DropdownMenuItem>
                        {doc.content && <DropdownMenuItem onSelect={() => convertToSermon(doc)}><BookOpen /> Converter em sermão</DropdownMenuItem>}
                        <DropdownMenuItem onSelect={async () => { await apiPost(`/api/documents/${doc.id}`, { action: 'duplicar' }); toast.success('Documento duplicado.'); refresh() }}><Copy /> Duplicar</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => downloadFile(`/api/documents/${doc.id}/file?download=1`, doc.name).catch(() => toast.error('Não foi possível baixar o arquivo.'))}><Download /> Baixar original</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem destructive onSelect={() => setConfirmDelete(doc)}><Trash2 /> Mover para lixeira</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
                <Link href={`/documento/${doc.id}`} className="mt-3 line-clamp-2 text-sm font-semibold hover:text-gold" title={doc.name}>{doc.name}</Link>
                <p className="mt-1 text-xs text-muted-foreground">
                  {KIND_LABEL[doc.kind]} · {formatBytes(doc.sizeBytes)}{doc.pageCount ? ` · ${doc.pageCount} pág.` : ''}
                </p>
                {doc.importWarnings?.length > 0 && <p className="mt-2 line-clamp-2 text-[11px] text-amber-600 dark:text-amber-400">{doc.importWarnings[0]}</p>}
                <div className="mt-auto flex items-center justify-between pt-4">
                  <Badge variant="outline">{relativeDate(doc.updatedAt)}</Badge>
                  <Button variant="gold" size="sm" asChild><Link href={`/documento/${doc.id}`}>Abrir <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
        title="Mover documento para a lixeira?"
        description={confirmDelete?.name}
        confirmLabel="Mover para lixeira"
        destructive
        onConfirm={async () => {
          if (!confirmDelete) return
          await apiDelete(`/api/documents/${confirmDelete.id}`)
          toast.success('Documento movido para a lixeira.')
          await refresh()
        }}
      />
    </div>
  )
}
