'use client'

import * as React from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ArrowRight, BookOpen, FileText, Folder, Star, Trash2 } from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { apiGet, apiPost, ApiClientError } from '@/lib/client/api'
import { relativeDate } from '@/lib/utils'
import { getReferenceText, parseReference } from '@/lib/bible/books'
import type { DocumentRecord, FavoriteKind, FavoriteRecord, FolderRecord, SermonRecord } from '@/lib/types'

interface ResolvedFavorite {
  id: string
  kind: FavoriteKind
  title: string
  subtitle: string
  href: string
  verseText?: string
}

const LABELS: Record<FavoriteKind, string> = {
  SERMON: 'Sermões', FOLDER: 'Pastas', DOCUMENT: 'Documentos', VERSE: 'Versículos',
}
const ICONS = { SERMON: BookOpen, FOLDER: Folder, DOCUMENT: FileText, VERSE: Star }

export default function FavoritesPage() {
  const [tab, setTab] = React.useState<'TODOS' | FavoriteKind>('TODOS')
  const [favorites, setFavorites] = React.useState<FavoriteRecord[]>([])
  const [sermons, setSermons] = React.useState<SermonRecord[]>([])
  const [folders, setFolders] = React.useState<FolderRecord[]>([])
  const [documents, setDocuments] = React.useState<DocumentRecord[]>([])
  const [verseTexts, setVerseTexts] = React.useState<Record<string, string>>({})
  const [loading, setLoading] = React.useState(true)

  const load = React.useCallback(async () => {
    try {
      const [fav, ser, fol, doc] = await Promise.all([
        apiGet<{ favorites: FavoriteRecord[] }>('/api/favorites'),
        apiGet<{ sermons: SermonRecord[] }>('/api/sermons?limite=500'),
        apiGet<{ folders: FolderRecord[] }>('/api/folders'),
        apiGet<{ documents: DocumentRecord[] }>('/api/documents?limite=500'),
      ])
      setFavorites(fav.favorites)
      setSermons(ser.sermons)
      setFolders(fol.folders)
      setDocuments(doc.documents)
      const verseRefs = fav.favorites.filter((f) => f.kind === 'VERSE').map((f) => f.targetId)
      const texts: Record<string, string> = {}
      await Promise.all(verseRefs.slice(0, 20).map(async (ref) => {
        if (!parseReference(ref)) return
        try { const r = await getReferenceText(ref); if (r) texts[ref] = r.text } catch { /* texto opcional */ }
      }))
      setVerseTexts(texts)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao carregar os favoritos.')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void (async () => { await load() })()
  }, [load])

  const resolved = React.useMemo<ResolvedFavorite[]>(() => favorites.map((f) => {
    if (f.kind === 'SERMON') {
      const s = sermons.find((x) => x.id === f.targetId)
      return { id: f.id, kind: f.kind, title: s?.title ?? 'Sermão removido', subtitle: s?.mainVerse ?? s?.theme ?? relativeDate(f.createdAt), href: s ? `/sermon/${s.id}` : '/biblioteca' }
    }
    if (f.kind === 'FOLDER') {
      const d = folders.find((x) => x.id === f.targetId)
      return { id: f.id, kind: f.kind, title: d?.name ?? 'Pasta removida', subtitle: relativeDate(f.createdAt), href: '/biblioteca' }
    }
    if (f.kind === 'DOCUMENT') {
      const d = documents.find((x) => x.id === f.targetId)
      return { id: f.id, kind: f.kind, title: d?.name ?? 'Documento removido', subtitle: `${d?.kind ?? ''} · ${relativeDate(f.createdAt)}`, href: d ? `/documento/${d.id}` : '/documentos' }
    }
    return { id: f.id, kind: f.kind, title: f.targetId, subtitle: verseTexts[f.targetId]?.split('\n')[0]?.slice(0, 120) ?? 'Versículo bíblico', href: `/biblia?ref=${encodeURIComponent(f.targetId)}`, verseText: verseTexts[f.targetId] }
  }), [favorites, sermons, folders, documents, verseTexts])

  const visible = tab === 'TODOS' ? resolved : resolved.filter((r) => r.kind === tab)

  const removeFavorite = async (item: ResolvedFavorite) => {
    try {
      await apiPost('/api/favorites', { kind: item.kind, targetId: item.kind === 'VERSE' ? item.title : favorites.find((f) => f.id === item.id)?.targetId })
      setFavorites((prev) => prev.filter((f) => f.id !== item.id))
      toast.success('Removido dos favoritos.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível remover o favorito.')
    }
  }

  return (
    <div className="mx-auto max-w-[1000px] p-4 sm:p-6 lg:p-8">
      <PageHeader title="Favoritos" description="Acesse rapidamente sermões, pastas, documentos e versículos que você marcou." />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="mb-5">
        <TabsList className="flex h-auto flex-wrap">
          <TabsTrigger value="TODOS">Todos ({resolved.length})</TabsTrigger>
          {(Object.keys(LABELS) as FavoriteKind[]).map((kind) => (
            <TabsTrigger key={kind} value={kind}>{LABELS[kind]} ({resolved.filter((r) => r.kind === kind).length})</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
      ) : visible.length === 0 ? (
        <EmptyState icon={Star} title="Nenhum favorito nesta categoria"
          description="Use a estrela em sermões, pastas, documentos ou versículos para fixá-los aqui." />
      ) : (
        <div className="space-y-2">
          {visible.map((item) => {
            const Icon = ICONS[item.kind]
            return (
              <div key={item.id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 card-shadow transition-colors hover:border-gold/60">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-gold/10 dark:text-gold"><Icon className="h-5 w-5" /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={item.href} className="truncate text-sm font-semibold hover:text-gold">{item.title}</Link>
                    <Badge variant="outline" className="text-[10px]">{LABELS[item.kind]}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.subtitle}</p>
                  {item.verseText && <p className="mt-1.5 line-clamp-2 font-serif text-xs text-muted-foreground">{item.verseText}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="outline" size="sm" asChild><Link href={item.href}><ArrowRight className="h-3.5 w-3.5" /><span className="hidden sm:inline">Abrir</span></Link></Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => removeFavorite(item)} title="Remover favorito" aria-label="Remover favorito"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
