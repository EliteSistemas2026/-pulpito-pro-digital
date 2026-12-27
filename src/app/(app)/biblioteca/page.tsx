'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import {
  Archive, ArrowRight, BookOpen, CheckSquare, ChevronRight, Copy,
  Folder, FolderOpen, FolderPlus, Grid2X2, Home, List, MoreHorizontal,
  Pencil, Pin, Plus, Search, Star, Tag, Trash2, X, ArchiveRestore, MoveRight,
} from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/page-header'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { StatusBadge, SERMON_STATUS, SERMON_TYPES } from '@/components/status-badge'
import { apiDelete, apiGet, apiPatch, apiPost, ApiClientError } from '@/lib/client/api'
import { cn, relativeDate } from '@/lib/utils'
import { countWords, readingMinutes } from '@/lib/documents/tiptap-utils'
import type { FolderRecord, SermonRecord, TagRecord } from '@/lib/types'

const COLORS = ['#C9A227', '#0B1F3A', '#1D4273', '#0F766E', '#BE123C', '#7C3AED', '#B45309', '#475569']

function subscribeStorage(callback: () => void): () => void {
  window.addEventListener('storage', callback)
  return () => window.removeEventListener('storage', callback)
}
function getLibraryView(): 'lista' | 'grade' {
  return localStorage.getItem('pulpito:library-view') === 'grade' ? 'grade' : 'lista'
}
const ICONS = ['folder', 'book', 'sparkles', 'heart', 'flag', 'cross']

function FolderIcon({ icon, color, className }: { icon: string; color: string; className?: string }) {
  const props = { className: cn('h-4 w-4', className), style: { color } }
  if (icon === 'book') return <BookOpen {...props} />
  if (icon === 'heart') return <Star {...props} />
  if (icon === 'flag') return <FlagIcon {...props} />
  if (icon === 'cross') return <FolderOpen {...props} />
  if (icon === 'sparkles') return <FolderOpen {...props} />
  return <Folder {...props} />
}
function FlagIcon({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <Archive className={className} style={style} />
}

export default function LibraryPage() {
  const router = useRouter()
  const search = useSearchParams()
  const initialFolder = search.get('pasta') || ''
  const initialStatus = search.get('status') || ''

  const [allFolders, setAllFolders] = React.useState<FolderRecord[]>([])
  const [sermons, setSermons] = React.useState<SermonRecord[]>([])
  const [tags, setTags] = React.useState<TagRecord[]>([])
  const [loading, setLoading] = React.useState(true)
  const [currentFolderId, setCurrentFolderId] = React.useState<string | null>(initialFolder || null)
  const [viewOverride, setViewOverride] = React.useState<'lista' | 'grade' | null>(null)
  const viewStored = React.useSyncExternalStore(subscribeStorage, getLibraryView, () => 'lista' as const)
  const view = viewOverride ?? viewStored
  const [query, setQuery] = React.useState('')
  const [statusFilter, setStatusFilter] = React.useState<string>(initialStatus)
  const [tagFilter, setTagFilter] = React.useState<string>('')
  const [showFavoritesOnly, setShowFavoritesOnly] = React.useState(false)
  const [showPinnedOnly, setShowPinnedOnly] = React.useState(false)
  const [showArchived, setShowArchived] = React.useState(false)
  const [sortBy, setSortBy] = React.useState<'updatedAt' | 'title' | 'createdAt'>('updatedAt')
  const [selected, setSelected] = React.useState<string[]>([])
  const [dragItem, setDragItem] = React.useState<{ type: 'FOLDER' | 'SERMON'; id: string } | null>(null)
  const [dropTarget, setDropTarget] = React.useState<string | null>(null)

  const [folderDialog, setFolderDialog] = React.useState<null | { mode: 'criar' | 'editar'; folder?: FolderRecord }>(null)
  const [folderForm, setFolderForm] = React.useState({ name: '', color: COLORS[0], icon: 'folder', isFavorite: false })
  const [moveDialog, setMoveDialog] = React.useState<null | { type: 'FOLDER' | 'SERMON'; ids: string[]; label: string }>(null)
  const [moveTarget, setMoveTarget] = React.useState<string>('__root')
  const [tagDialog, setTagDialog] = React.useState(false)
  const [newTagName, setNewTagName] = React.useState('')
  const [confirmDelete, setConfirmDelete] = React.useState<null | { title: string; description: string; onConfirm: () => Promise<void> }>(null)

  const refresh = React.useCallback(async () => {
    try {
      const [f, s, t] = await Promise.all([
        apiGet<{ folders: FolderRecord[] }>('/api/folders?todas=1'),
        apiGet<{ sermons: SermonRecord[] }>('/api/sermons?limite=1000'),
        apiGet<{ tags: TagRecord[] }>('/api/tags'),
      ])
      setAllFolders(f.folders)
      setSermons(s.sermons)
      setTags(t.tags)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao carregar a biblioteca.')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void (async () => { await refresh() })()
  }, [refresh])

  const setViewMode = (v: 'lista' | 'grade') => {
    setViewOverride(v)
    localStorage.setItem('pulpito:library-view', v)
  }

  const breadcrumbs = React.useMemo(() => {
    const trail: FolderRecord[] = []
    let id = currentFolderId
    const seen = new Set<string>()
    while (id && !seen.has(id)) {
      seen.add(id)
      const folder = allFolders.find((f) => f.id === id)
      if (!folder) break
      trail.unshift(folder)
      id = folder.parentId
    }
    return trail
  }, [allFolders, currentFolderId])

  const subfolders = React.useMemo(() =>
    allFolders.filter((f) => f.parentId === currentFolderId && !(showFavoritesOnly && !f.isFavorite))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'pt-BR')),
  [allFolders, currentFolderId, showFavoritesOnly])

  const descendantIds = React.useCallback((folderId: string): Set<string> => {
    const ids = new Set<string>([folderId])
    let changed = true
    while (changed) {
      changed = false
      for (const f of allFolders) {
        if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) { ids.add(f.id); changed = true }
      }
    }
    return ids
  }, [allFolders])

  // IDs de pastas e subpastas para "Todas as mensagens" da pasta atual.
  const visibleSermons = React.useMemo(() => {
    const q = query.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    const folderScope = currentFolderId ? descendantIds(currentFolderId) : null
    return sermons
      .filter((s) => (showArchived ? s.isArchived : !s.isArchived))
      .filter((s) => !folderScope || (s.folderId && folderScope.has(s.folderId)))
      .filter((s) => (statusFilter ? s.status === statusFilter : true))
      .filter((s) => !showFavoritesOnly || s.isFavorite)
      .filter((s) => !showPinnedOnly || s.isPinned)
      .filter((s) => !q || [s.title, s.subtitle, s.mainVerse, s.theme, s.plainText].some((v) =>
        (v ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q)))
      .sort((a, b) => {
        if (sortBy === 'title') return a.title.localeCompare(b.title, 'pt-BR')
        if (sortBy === 'createdAt') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      })
  }, [sermons, currentFolderId, descendantIds, showArchived, statusFilter, showFavoritesOnly, showPinnedOnly, query, sortBy])

  const openFolderDialog = (mode: 'criar' | 'editar', folder?: FolderRecord) => {
    setFolderForm(folder
      ? { name: folder.name, color: folder.color, icon: folder.icon, isFavorite: folder.isFavorite }
      : { name: '', color: COLORS[Math.floor(Math.random() * COLORS.length)], icon: 'folder', isFavorite: false })
    setFolderDialog({ mode, folder })
  }

  const saveFolder = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!folderDialog) return
    try {
      if (folderDialog.mode === 'criar') {
        await apiPost('/api/folders', { ...folderForm, parentId: currentFolderId })
        toast.success('Pasta criada.')
      } else if (folderDialog.folder) {
        await apiPatch(`/api/folders/${folderDialog.folder.id}`, { ...folderForm, expectedVersion: folderDialog.folder.version })
        toast.success('Pasta atualizada.')
      }
      setFolderDialog(null)
      await refresh()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível salvar a pasta.')
    }
  }

  const moveItems = async (type: 'FOLDER' | 'SERMON', ids: string[], parentId: string | null) => {
    try {
      for (const id of ids) {
        const endpoint = type === 'FOLDER' ? `/api/folders/${id}` : `/api/sermons/${id}`
        const record = type === 'FOLDER' ? allFolders.find((f) => f.id === id) : sermons.find((s) => s.id === id)
        await apiPatch(endpoint, { folderId: parentId, ...(type === 'FOLDER' ? { parentId } : {}), expectedVersion: record?.version })
      }
      toast.success(`${ids.length} item(ns) movido(s).`)
      setMoveDialog(null)
      setSelected([])
      await refresh()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível mover o(s) item(ns).')
    }
  }

  const handleDrop = async (targetId: string | null) => {
    const item = dragItem
    setDragItem(null)
    setDropTarget(null)
    if (!item) return
    if (item.type === 'FOLDER' && targetId && (targetId === item.id || descendantIds(item.id).has(targetId))) {
      toast.error('Não é possível mover uma pasta para si mesma ou para uma subpasta.')
      return
    }
    const current = item.type === 'FOLDER'
      ? allFolders.find((f) => f.id === item.id)?.parentId
      : sermons.find((s) => s.id === item.id)?.folderId
    if ((current ?? null) === targetId) return
    await moveItems(item.type, [item.id], targetId)
  }

  const toggleSelect = (id: string) => setSelected((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id])

  const bulkAction = async (action: 'favoritar' | 'fixar' | 'arquivar' | 'lixeira') => {
    if (!selected.length) return
    try {
      for (const id of selected) {
        const sermon = sermons.find((s) => s.id === id)
        if (!sermon) continue
        if (action === 'favoritar') await apiPatch(`/api/sermons/${id}`, { isFavorite: !sermon.isFavorite })
        else if (action === 'fixar') await apiPatch(`/api/sermons/${id}`, { isPinned: !sermon.isPinned })
        else if (action === 'arquivar') await apiPatch(`/api/sermons/${id}`, { isArchived: !sermon.isArchived })
        else await apiDelete(`/api/sermons/${id}`)
      }
      toast.success('Ação aplicada aos itens selecionados.')
      setSelected([])
      await refresh()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha na ação em lote.')
    }
  }

  const singleSermonAction = async (sermon: SermonRecord, action: string) => {
    try {
      if (action === 'duplicar') {
        const { sermon: copy } = await apiPost<{ sermon: SermonRecord }>(`/api/sermons/${sermon.id}`, { action: 'duplicar' })
        toast.success('Sermão duplicado.')
        await refresh()
        return copy
      }
      if (action === 'excluir') {
        setConfirmDelete({
          title: 'Mover sermão para a lixeira?',
          description: `"${sermon.title}" poderá ser restaurado em até 30 dias.`,
          onConfirm: async () => {
            await apiDelete(`/api/sermons/${sermon.id}`)
            toast.success('Sermão movido para a lixeira.')
            await refresh()
          },
        })
        return
      }
      await apiPatch(`/api/sermons/${sermon.id}`, {
        ...(action === 'favoritar' ? { isFavorite: !sermon.isFavorite } : {}),
        ...(action === 'fixar' ? { isPinned: !sermon.isPinned } : {}),
        ...(action === 'arquivar' ? { isArchived: !sermon.isArchived } : {}),
      })
      toast.success('Sermão atualizado.')
      await refresh()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível concluir a ação.')
    }
  }

  const deleteFolder = (folder: FolderRecord) => {
    setConfirmDelete({
      title: 'Mover pasta para a lixeira?',
      description: `A pasta "${folder.name}" e seu conteúdo poderão ser restaurados em até 30 dias.`,
      onConfirm: async () => {
        await apiDelete(`/api/folders/${folder.id}`)
        toast.success('Pasta movida para a lixeira.')
        if (currentFolderId === folder.id) setCurrentFolderId(folder.parentId)
        await refresh()
      },
    })
  }

  const createTag = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!newTagName.trim()) return
    try {
      await apiPost('/api/tags', { name: newTagName.trim(), color: COLORS[Math.floor(Math.random() * COLORS.length)] })
      setNewTagName('')
      toast.success('Tag criada.')
      await refresh()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível criar a tag.')
    }
  }

  const deleteTag = async (tag: TagRecord) => {
    try {
      await apiDelete(`/api/tags/${tag.id}`)
      if (tagFilter === tag.id) setTagFilter('')
      toast.success('Tag removida.')
      await refresh()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível remover a tag.')
    }
  }

  const folderCandidates = React.useMemo(() => {
    if (!moveDialog) return []
    const excluded = moveDialog.type === 'FOLDER' ? descendantIds(moveDialog.ids[0]) : new Set<string>()
    return allFolders.filter((f) => !excluded.has(f.id))
  }, [allFolders, moveDialog, descendantIds])

  const folderDepth = (folder: FolderRecord): number => {
    let depth = 0
    let parentId = folder.parentId
    const seen = new Set<string>()
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId)
      depth++
      parentId = allFolders.find((f) => f.id === parentId)?.parentId ?? null
    }
    return depth
  }

  return (
    <div className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Biblioteca"
        description="Organize seus sermões em pastas, com tags, favoritos e seleção múltipla."
        actions={
          <>
            <Button variant="outline" onClick={() => openFolderDialog('criar')}><FolderPlus className="h-4 w-4" /> Nova pasta</Button>
            <Button className="gold" asChild><Link href={`/sermons/novo${currentFolderId ? `?pasta=${currentFolderId}` : ''}`}><Plus className="h-4 w-4" /> Novo sermão</Link></Button>
          </>
        }
      />

      {/* Breadcrumbs e barra de ferramentas */}
      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-card p-3 card-shadow lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto text-sm">
          <button type="button" onClick={() => setCurrentFolderId(null)}
            onDragOver={(e) => { e.preventDefault(); setDropTarget('__root') }}
            onDragLeave={() => setDropTarget(null)}
            onDrop={(e) => { e.preventDefault(); handleDrop(null) }}
            className={cn('flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 font-medium transition-colors', !currentFolderId ? 'bg-accent text-gold' : 'text-muted-foreground hover:bg-muted hover:text-foreground', dropTarget === '__root' && 'ring-2 ring-gold')}>
            <Home className="h-4 w-4" /> Todas as pastas
          </button>
          {breadcrumbs.map((folder, index) => (
            <React.Fragment key={folder.id}>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              <button type="button" onClick={() => setCurrentFolderId(folder.id)}
                onDragOver={(e) => { e.preventDefault(); setDropTarget(folder.id) }}
                onDragLeave={() => setDropTarget(null)}
                onDrop={(e) => { e.preventDefault(); handleDrop(folder.id) }}
                className={cn('flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 font-medium transition-colors', index === breadcrumbs.length - 1 ? 'bg-accent text-gold' : 'text-muted-foreground hover:bg-muted hover:text-foreground', dropTarget === folder.id && 'ring-2 ring-gold')}>
                <FolderIcon icon={folder.icon} color={folder.color} /> {folder.name}
              </button>
            </React.Fragment>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="h-9 pl-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filtrar nesta pasta..." />
          </div>
          <Select value={statusFilter || '__all'} onValueChange={(v) => setStatusFilter(v === '__all' ? '' : v)}>
            <SelectTrigger className="h-9 w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Todos os status</SelectItem>
              {Object.entries(SERMON_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
            <SelectTrigger className="h-9 w-[145px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="updatedAt">Mais recentes</SelectItem>
              <SelectItem value="createdAt">Data de criação</SelectItem>
              <SelectItem value="title">Ordem alfabética</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center rounded-lg border border-border p-0.5">
            <Button variant={view === 'lista' ? 'secondary' : 'ghost'} size="icon-sm" onClick={() => setViewMode('lista')} title="Visualização em lista" aria-label="Lista"><List className="h-4 w-4" /></Button>
            <Button variant={view === 'grade' ? 'secondary' : 'ghost'} size="icon-sm" onClick={() => setViewMode('grade')} title="Visualização em grade" aria-label="Grade"><Grid2X2 className="h-4 w-4" /></Button>
          </div>
        </div>
      </div>

      {/* Filtros rápidos e tags */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Button variant={showFavoritesOnly ? 'gold' : 'outline'} size="sm" onClick={() => setShowFavoritesOnly((v) => !v)}><Star className="h-3.5 w-3.5" /> Favoritos</Button>
        <Button variant={showPinnedOnly ? 'gold' : 'outline'} size="sm" onClick={() => setShowPinnedOnly((v) => !v)}><Pin className="h-3.5 w-3.5" /> Fixados</Button>
        <Button variant={showArchived ? 'gold' : 'outline'} size="sm" onClick={() => setShowArchived((v) => !v)}><ArchiveRestore className="h-3.5 w-3.5" /> Arquivados</Button>
        <span className="mx-1 h-5 w-px bg-border" />
        <div className="flex flex-wrap items-center gap-1.5">
          {tags.map((tag) => (
            <button key={tag.id} type="button" onClick={() => setTagFilter(tagFilter === tag.id ? '' : tag.id)}
              className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors', tagFilter === tag.id ? 'border-gold bg-accent text-accent-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground')}>
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} />{tag.name}
            </button>
          ))}
          <Dialog open={tagDialog} onOpenChange={setTagDialog}>
            <Button variant="ghost" size="sm" onClick={() => setTagDialog(true)} className="text-xs"><Tag className="h-3.5 w-3.5" /> Gerenciar tags</Button>
            <DialogContent className="max-w-md">
              <DialogHeader><DialogTitle>Tags</DialogTitle><DialogDescription>Crie tags para classificar seus sermões.</DialogDescription></DialogHeader>
              <form onSubmit={createTag} className="flex gap-2">
                <Input value={newTagName} onChange={(e) => setNewTagName(e.target.value)} placeholder="Nome da tag" maxLength={40} required />
                <Button type="submit">Adicionar</Button>
              </form>
              <div className="flex flex-wrap gap-2 pt-1">
                {tags.map((tag) => (
                  <span key={tag.id} className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} />{tag.name}
                    <button type="button" onClick={() => deleteTag(tag)} className="text-muted-foreground hover:text-destructive" title="Remover tag"><X className="h-3 w-3" /></button>
                  </span>
                ))}
                {tags.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma tag criada ainda.</p>}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Barra de seleção múltipla */}
      {selected.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-gold/40 bg-accent px-4 py-2.5 text-sm">
          <span className="font-semibold text-accent-foreground">{selected.length} sermão(ões) selecionado(s)</span>
          <div className="ml-auto flex flex-wrap gap-1.5">
            <Button variant="outline" size="sm" onClick={() => bulkAction('favoritar')}><Star className="h-3.5 w-3.5" /> Favoritar</Button>
            <Button variant="outline" size="sm" onClick={() => bulkAction('fixar')}><Pin className="h-3.5 w-3.5" /> Fixar</Button>
            <Button variant="outline" size="sm" onClick={() => bulkAction('arquivar')}><Archive className="h-3.5 w-3.5" /> Arquivar</Button>
            <Button variant="outline" size="sm" onClick={() => setMoveDialog({ type: 'SERMON', ids: selected, label: `${selected.length} sermões` })}><MoveRight className="h-3.5 w-3.5" /> Mover</Button>
            <Button variant="destructive" size="sm" onClick={() => bulkAction('lixeira')}><Trash2 className="h-3.5 w-3.5" /> Lixeira</Button>
            <Button variant="ghost" size="icon-sm" onClick={() => setSelected([])} title="Limpar seleção"><X className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
      ) : (
        <>
          {/* Pastas */}
          {subfolders.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pastas ({subfolders.length})</h2>
              <div className={cn('grid gap-3', view === 'grade' ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3')}>
                {subfolders.map((folder) => {
                  const count = sermons.filter((s) => !s.isArchived && s.folderId && descendantIds(folder.id).has(s.folderId)).length
                  const childrenCount = allFolders.filter((f) => f.parentId === folder.id).length
                  return (
                    <div key={folder.id}
                      draggable
                      onDragStart={() => setDragItem({ type: 'FOLDER', id: folder.id })}
                      onDragEnd={() => { setDragItem(null); setDropTarget(null) }}
                      onDragOver={(e) => { e.preventDefault(); setDropTarget(folder.id) }}
                      onDragLeave={() => setDropTarget(null)}
                      onDrop={(e) => { e.preventDefault(); handleDrop(folder.id) }}
                      onDoubleClick={() => setCurrentFolderId(folder.id)}
                      className={cn('group flex items-center gap-3 rounded-xl border border-border bg-card p-3.5 card-shadow transition-all hover:border-gold/60 cursor-grab active:cursor-grabbing', dropTarget === folder.id && 'ring-2 ring-gold')}>
                      <button type="button" onClick={() => setCurrentFolderId(folder.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${folder.color}1A` }}>
                          <FolderIcon icon={folder.icon} color={folder.color} className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-foreground">{folder.name}</span>
                            {folder.isFavorite && <Star className="h-3.5 w-3.5 shrink-0 fill-gold text-gold" />}
                          </div>
                          <p className="text-xs text-muted-foreground">{count} sermão(ões){childrenCount ? ` · ${childrenCount} subpasta(s)` : ''}</p>
                        </div>
                      </button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Opções de ${folder.name}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setCurrentFolderId(folder.id)}><FolderOpen /> Abrir</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => openFolderDialog('editar', folder)}><Pencil /> Renomear / estilo</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => apiPatch(`/api/folders/${folder.id}`, { isFavorite: !folder.isFavorite }).then(refresh)}><Star /> {folder.isFavorite ? 'Remover dos favoritos' : 'Favoritar'}</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setMoveDialog({ type: 'FOLDER', ids: [folder.id], label: folder.name })}><MoveRight /> Mover para...</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => apiPost(`/api/folders/${folder.id}`, { action: 'duplicar' }).then(() => { toast.success('Pasta duplicada.'); refresh() })}><Copy /> Duplicar</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem destructive onSelect={() => deleteFolder(folder)}><Trash2 /> Mover para lixeira</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* Sermões */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Sermões ({visibleSermons.length}){currentFolderId ? ` em ${breadcrumbs.at(-1)?.name}` : ' na biblioteca'}
              </h2>
              {visibleSermons.length > 0 && (
                <button type="button" onClick={() => setSelected(selected.length === visibleSermons.length ? [] : visibleSermons.map((s) => s.id))}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
                  <CheckSquare className="h-3.5 w-3.5" /> {selected.length === visibleSermons.length ? 'Desmarcar todos' : 'Selecionar todos'}
                </button>
              )}
            </div>
            {visibleSermons.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="Nenhum sermão encontrado"
                description="Ajuste os filtros ou crie uma nova mensagem para começar sua biblioteca."
                action={<Button className="gold" asChild><Link href={`/sermons/novo${currentFolderId ? `?pasta=${currentFolderId}` : ''}`}><Plus className="h-4 w-4" /> Novo sermão</Link></Button>}
              />
            ) : view === 'lista' ? (
              <div className="space-y-2">
                {visibleSermons.map((sermon) => (
                  <div key={sermon.id}
                    draggable
                    onDragStart={() => setDragItem({ type: 'SERMON', id: sermon.id })}
                    onDragEnd={() => { setDragItem(null); setDropTarget(null) }}
                    className={cn('flex flex-col gap-2 rounded-xl border border-border bg-card p-3.5 card-shadow transition-colors hover:border-gold/50 sm:flex-row sm:items-center',
                      selected.includes(sermon.id) && 'border-gold bg-accent/40')}>
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Checkbox checked={selected.includes(sermon.id)} onCheckedChange={() => toggleSelect(sermon.id)} aria-label={`Selecionar ${sermon.title}`} />
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-gold/10 dark:text-gold"><BookOpen className="h-5 w-5" /></div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link href={`/sermon/${sermon.id}`} className="truncate text-sm font-semibold text-foreground hover:text-gold">{sermon.title}</Link>
                          {sermon.isPinned && <Pin className="h-3.5 w-3.5 text-gold" />}
                          {sermon.isFavorite && <Star className="h-3.5 w-3.5 fill-gold text-gold" />}
                          {sermon.isArchived && <Badge variant="outline">Arquivado</Badge>}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {[sermon.mainVerse, SERMON_TYPES[sermon.sermonType], `${countWords(sermon.plainText)} palavras · ~${readingMinutes(sermon.plainText)} min`, `Editado ${relativeDate(sermon.updatedAt)}`].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pl-7 sm:justify-end sm:pl-0">
                      <StatusBadge status={sermon.status} />
                      <Button variant="outline" size="sm" asChild><Link href={`/pulpito/${sermon.id}`}>Apresentar <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Opções de ${sermon.title}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => router.push(`/sermon/${sermon.id}`)}><Pencil /> Editar</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => singleSermonAction(sermon, 'favoritar')}><Star /> {sermon.isFavorite ? 'Desfavoritar' : 'Favoritar'}</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => singleSermonAction(sermon, 'fixar')}><Pin /> {sermon.isPinned ? 'Desafixar' : 'Fixar no topo'}</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => singleSermonAction(sermon, 'arquivar')}><Archive /> {sermon.isArchived ? 'Desarquivar' : 'Arquivar'}</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setMoveDialog({ type: 'SERMON', ids: [sermon.id], label: sermon.title })}><MoveRight /> Mover para pasta...</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => singleSermonAction(sermon, 'duplicar')}><Copy /> Duplicar</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem destructive onSelect={() => singleSermonAction(sermon, 'excluir')}><Trash2 /> Mover para lixeira</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleSermons.map((sermon) => (
                  <Card key={sermon.id} className="flex flex-col p-4 transition-all hover:border-gold/60 hover:-translate-y-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-gold/10 dark:text-gold"><BookOpen className="h-5 w-5" /></div>
                      <div className="flex items-center gap-1">
                        <Checkbox checked={selected.includes(sermon.id)} onCheckedChange={() => toggleSelect(sermon.id)} aria-label={`Selecionar ${sermon.title}`} />
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Opções"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => singleSermonAction(sermon, 'favoritar')}><Star /> {sermon.isFavorite ? 'Desfavoritar' : 'Favoritar'}</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setMoveDialog({ type: 'SERMON', ids: [sermon.id], label: sermon.title })}><MoveRight /> Mover</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => singleSermonAction(sermon, 'duplicar')}><Copy /> Duplicar</DropdownMenuItem>
                            <DropdownMenuItem destructive onSelect={() => singleSermonAction(sermon, 'excluir')}><Trash2 /> Lixeira</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                    <Link href={`/sermon/${sermon.id}`} className="mt-3 line-clamp-2 text-sm font-semibold hover:text-gold">{sermon.title}</Link>
                    <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{sermon.mainVerse || SERMON_TYPES[sermon.sermonType]}</p>
                    <div className="mt-auto flex items-center justify-between pt-4">
                      <StatusBadge status={sermon.status} />
                      <span className="text-[11px] text-muted-foreground">{relativeDate(sermon.updatedAt)}</span>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button variant="outline" size="sm" className="flex-1" asChild><Link href={`/sermon/${sermon.id}`}>Editar</Link></Button>
                      <Button variant="gold" size="sm" className="flex-1" asChild><Link href={`/pulpito/${sermon.id}`}>Púlpito</Link></Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Diálogo de pasta */}
      <Dialog open={Boolean(folderDialog)} onOpenChange={(open) => !open && setFolderDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{folderDialog?.mode === 'criar' ? 'Nova pasta' : 'Editar pasta'}</DialogTitle>
            <DialogDescription>{folderDialog?.mode === 'criar' ? `Criada em ${breadcrumbs.at(-1)?.name ?? 'Todas as pastas'}` : 'Altere nome, cor, ícone e favorito.'}</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveFolder} className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="folder-name">Nome</Label><Input id="folder-name" required maxLength={120} value={folderForm.name} onChange={(e) => setFolderForm((f) => ({ ...f, name: e.target.value }))} placeholder="Ex.: Sermões dominicais" /></div>
            <div>
              <Label>Cor</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button key={c} type="button" onClick={() => setFolderForm((f) => ({ ...f, color: c }))}
                    className={cn('h-7 w-7 rounded-full border-2 transition-transform', folderForm.color === c ? 'scale-110 border-foreground' : 'border-transparent')}
                    style={{ backgroundColor: c }} aria-label={`Cor ${c}`} />
                ))}
              </div>
            </div>
            <div>
              <Label>Ícone</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {ICONS.map((icon) => (
                  <button key={icon} type="button" onClick={() => setFolderForm((f) => ({ ...f, icon }))}
                    className={cn('flex h-9 w-9 items-center justify-center rounded-lg border', folderForm.icon === icon ? 'border-gold bg-accent' : 'border-border')}>
                    <FolderIcon icon={icon} color={folderForm.color} />
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={folderForm.isFavorite} onCheckedChange={(v) => setFolderForm((f) => ({ ...f, isFavorite: v === true }))} /> Marcar como favorita</label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFolderDialog(null)}>Cancelar</Button>
              <Button type="submit" className="gold">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Diálogo de mover */}
      <Dialog open={Boolean(moveDialog)} onOpenChange={(open) => !open && setMoveDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Mover item</DialogTitle><DialogDescription>Escolha a pasta de destino para &ldquo;{moveDialog?.label}&rdquo;.</DialogDescription></DialogHeader>
          <Select value={moveTarget} onValueChange={setMoveTarget}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__root">Todas as pastas (raiz)</SelectItem>
              {folderCandidates.map((f) => <SelectItem key={f.id} value={f.id}>{'— '.repeat(folderDepth(f))}{f.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMoveDialog(null)}>Cancelar</Button>
            <Button className="gold" onClick={() => moveDialog && moveItems(moveDialog.type, moveDialog.ids, moveTarget === '__root' ? null : moveTarget)}>Mover</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
        title={confirmDelete?.title ?? 'Confirmar'}
        description={confirmDelete?.description}
        confirmLabel="Mover para lixeira"
        destructive
        onConfirm={async () => { await confirmDelete?.onConfirm() }}
      />
    </div>
  )
}
