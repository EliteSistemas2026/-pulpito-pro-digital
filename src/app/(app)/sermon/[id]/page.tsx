'use client'

import * as React from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import UnderlineExtension from '@tiptap/extension-underline'
import { TextSelection } from '@tiptap/pm/state'
import Highlight from '@tiptap/extension-highlight'
import Placeholder from '@tiptap/extension-placeholder'
import TextAlign from '@tiptap/extension-text-align'
import { Color } from '@tiptap/extension-color'
import FontFamily from '@tiptap/extension-font-family'
import { FontSize, TextStyle } from '@tiptap/extension-text-style'
import { Image } from '@tiptap/extension-image'
import { Table } from '@tiptap/extension-table'
import { TableRow } from '@tiptap/extension-table-row'
import { TableHeader } from '@tiptap/extension-table-header'
import { TableCell } from '@tiptap/extension-table-cell'
import {
  AlignCenter, AlignLeft, AlignRight, ArrowLeft, Bold, BookOpen, Check, ChevronDown,
  Clock, CloudOff, Code, Download, FileCode2, FileText, Heading1, Heading2,
  Heading3, Highlighter, History, ImagePlus, Italic, Link2, List, ListOrdered,
  Loader2, MonitorPlay, PanelRight, Plus, Quote, Redo2, Save, Search,
  Sparkles, Strikethrough, Table as TableIcon, Underline, Undo2, X,
  Minus, Palette, WifiOff,
} from 'lucide-react'
import { SermonBlockExtension } from '@/components/editor/sermon-block-node'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { SERMON_STATUS, SERMON_TYPES } from '@/components/status-badge'
import { apiDelete, apiGet, apiPatch, apiPost, ApiClientError, saveBlob } from '@/lib/client/api'
import { cn, formatDateTime, relativeDate } from '@/lib/utils'
import { extractPlainText, extractTopics, readingMinutes, SERMON_BLOCKS, countWords, type TipTapNode } from '@/lib/documents/tiptap-utils'
import { exportToDocx, exportToHtml, exportToTxt } from '@/lib/documents/docx-export'
import { exportToPdf } from '@/lib/documents/pdf-export'
import { findReferencesInText, getReferenceText } from '@/lib/bible/books'
import { cacheSermon, enqueueOperation } from '@/lib/offline/db'
import { prepareForMinistry } from '@/lib/offline/sync'
import { BIBLE_BOOKS } from '@/lib/bible/books'
import { useOnlineStatus } from '@/hooks/use-online-status'
import type { FolderRecord, SermonRecord, SermonStatus, SermonTemplateRecord, SermonVersionRecord, TagRecord } from '@/lib/types'

const FONT_FAMILIES = ['Georgia', 'Libre Baskerville', 'Inter', 'Arial', 'Times New Roman', 'Verdana']
const FONT_SIZES = ['10pt', '11pt', '12pt', '14pt', '16pt', '18pt', '22pt']
type SaveState = 'salvo' | 'salvando' | 'pendente' | 'erro' | 'offline'

export default function SermonEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params)
  const online = useOnlineStatus()

  const [sermon, setSermon] = React.useState<SermonRecord | null>(null)
  const [tags, setTags] = React.useState<TagRecord[]>([])
  const [allTags, setAllTags] = React.useState<TagRecord[]>([])
  const [folders, setFolders] = React.useState<FolderRecord[]>([])
  const [loading, setLoading] = React.useState(true)
  const [notFound, setNotFound] = React.useState(false)
  const [saveState, setSaveState] = React.useState<SaveState>('salvo')
  const [lastSaved, setLastSaved] = React.useState<Date | null>(null)
  const [metaPanel, setMetaPanel] = React.useState(false)
  const [mobileMetaOpen, setMobileMetaOpen] = React.useState(false)
  const [outlineOpen, setOutlineOpen] = React.useState(false)
  const [versionsDialog, setVersionsDialog] = React.useState(false)
  const [versions, setVersions] = React.useState<SermonVersionRecord[]>([])
  const [templatesDialog, setTemplatesDialog] = React.useState(false)
  const [templates, setTemplates] = React.useState<SermonTemplateRecord[]>([])
  const [exportDialog, setExportDialog] = React.useState(false)
  const [findDialog, setFindDialog] = React.useState(false)
  const [findQuery, setFindQuery] = React.useState('')
  const [replaceQuery, setReplaceQuery] = React.useState('')
  const [findCount, setFindCount] = React.useState(0)
  const [linkDialog, setLinkDialog] = React.useState(false)
  const [linkUrl, setLinkUrl] = React.useState('')
  const [imageDialog, setImageDialog] = React.useState(false)
  const [imageUrl, setImageUrl] = React.useState('')
  const [preparing, setPreparing] = React.useState(false)
  const [exportOptions, setExportOptions] = React.useState<{ paperSize: 'A4' | 'LETTER'; marginMm: number; header: string; footer: string; pageNumbers: boolean }>({ paperSize: 'A4', marginMm: 20, header: '', footer: '', pageNumbers: true })
  const [progress, setProgress] = React.useState(0)
  const [detectedRefs, setDetectedRefs] = React.useState<Array<{ display: string; text: string }>>([])

  const latestVersion = React.useRef(1)
  const saveTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const dirty = React.useRef(false)
  const lastProgressPost = React.useRef(0)

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: true, HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' } },
      }),
      UnderlineExtension,
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      FontFamily.configure({ types: ['textStyle'] }),
      FontSize.configure({ types: ['textStyle'] }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Image.configure({ allowBase64: true, HTMLAttributes: { class: 'max-w-full rounded-lg' } }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({ placeholder: 'Escreva sua mensagem aqui... Use os blocos ministeriais para estruturar o sermão.' }),
      SermonBlockExtension,
    ],
    editorProps: {
      attributes: { class: 'sermon-prose min-h-[500px] px-4 py-6 sm:px-10 sm:py-8' },
    },
    onUpdate: ({ editor: ed }) => {
      dirty.current = true
      setSaveState(online ? 'pendente' : 'offline')
      const plain = extractPlainText(ed.getJSON())
      setFindCount(findQuery ? countOccurrences(plain, findQuery) : 0)
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(() => saveNow(ed), 1200)
    },
  })

  const saveNow = React.useCallback(async (ed: Editor | null = editor) => {
    if (!ed || !sermon || !dirty.current) return
    const content = ed.getJSON() as unknown as Record<string, unknown>
    const plainText = extractPlainText(content)
    const estimatedMinutes = Math.max(1, readingMinutes(plainText))
    if (!online) {
      try {
        await cacheSermon({ ...sermon, content, plainText, estimatedMinutes })
        await enqueueOperation({ entityType: 'SERMON', entityId: sermon.id, action: 'UPDATE', payload: { content, plainText, estimatedMinutes }, baseVersion: latestVersion.current })
        setSaveState('offline')
        dirty.current = false
      } catch {
        setSaveState('erro')
      }
      return
    }
    setSaveState('salvando')
    try {
      const result = await apiPatch<{ sermon: SermonRecord }>(`/api/sermons/${sermon.id}`, {
        content, plainText, estimatedMinutes, expectedVersion: latestVersion.current,
      })
      latestVersion.current = result.sermon.version
      setSermon(result.sermon)
      setLastSaved(new Date())
      setSaveState('salvo')
      dirty.current = false
      await cacheSermon(result.sermon).catch(() => undefined)
    } catch (error) {
      setSaveState('erro')
      if (error instanceof ApiClientError && error.status === 409) {
        toast.error('Este sermão foi alterado em outro dispositivo. Recarregue para resolver o conflito.', {
          action: { label: 'Recarregar', onClick: () => window.location.reload() },
        })
      } else {
        toast.error(error instanceof ApiClientError ? error.message : 'Falha ao salvar automaticamente.')
      }
    }
  }, [editor, sermon, online])

  const load = React.useCallback(async () => {
    try {
      const [sermonData, tagData, folderData] = await Promise.all([
        apiGet<{ sermon: SermonRecord; tags: TagRecord[] }>(`/api/sermons/${id}`),
        apiGet<{ tags: TagRecord[] }>('/api/tags'),
        apiGet<{ folders: FolderRecord[] }>('/api/folders?todas=1'),
      ])
      setSermon(sermonData.sermon)
      setTags(sermonData.tags)
      setAllTags(tagData.tags)
      setFolders(folderData.folders)
      latestVersion.current = sermonData.sermon.version
      setLastSaved(new Date(sermonData.sermon.updatedAt))
      if (editor) editor.commands.setContent((sermonData.sermon.content ?? { type: 'doc', content: [{ type: 'paragraph' }] }) as unknown as TipTapNode, { emitUpdate: false })
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 404) setNotFound(true)
      else toast.error(error instanceof ApiClientError ? error.message : 'Falha ao carregar o sermão.')
    } finally {
      setLoading(false)
    }
  }, [id, editor])

  React.useEffect(() => {
    void (async () => { await load() })()
  }, [load])

  // Carrega conteúdo quando o editor fica pronto (useEditor assíncrono).
  React.useEffect(() => {
    if (editor && sermon && editor.isEmpty && countWords(extractPlainText(sermon.content)) > 0) {
      editor.commands.setContent((sermon.content ?? { type: 'doc', content: [{ type: 'paragraph' }] }) as unknown as TipTapNode, { emitUpdate: false })
    }
  }, [editor, sermon])

  React.useEffect(() => {
    const handler = () => { if (dirty.current) saveNow() }
    window.addEventListener('beforeunload', handler)
    return () => {
      window.removeEventListener('beforeunload', handler)
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [saveNow])

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        saveNow()
        toast.success('Sermão salvo.')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [saveNow])

  const plainText = editor ? extractPlainText(editor.getJSON()) : (sermon?.plainText ?? '')
  const topics = React.useMemo(() => editor ? extractTopics(editor.getJSON()) : [], [editor])
  const words = countWords(plainText)
  const minutes = Math.max(1, readingMinutes(plainText))

  React.useEffect(() => {
    const refs = findReferencesInText(plainText).slice(0, 8)
    Promise.all(refs.map(async (r) => {
      try { return await getReferenceText(r.display) } catch { return null }
    })).then((results) => setDetectedRefs(results
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .map(({ display, text }) => ({ display, text }))))
  }, [plainText])

  const updateMeta = async (patch: Partial<SermonRecord>) => {
    if (!sermon) return
    try {
      const result = await apiPatch<{ sermon: SermonRecord }>(`/api/sermons/${sermon.id}`, patch)
      setSermon(result.sermon)
      latestVersion.current = result.sermon.version
      setLastSaved(new Date())
      toast.success('Informações atualizadas.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao atualizar informações.')
    }
  }

  const addTag = async (name: string) => {
    if (!sermon || !name.trim()) return
    try {
      const { tag } = await apiPost<{ tag: TagRecord }>('/api/tags', { name: name.trim() })
      const result = await apiPatch<{ sermon: SermonRecord; tags: TagRecord[] }>(`/api/sermons/${sermon.id}`, { tags: [...tags.map((t) => t.name), tag.name] })
      setSermon(result.sermon)
      setTags(result.tags ?? [tag])
      setAllTags((prev) => [...prev, tag])
      toast.success('Tag adicionada.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível adicionar a tag.')
    }
  }

  const removeTag = async (tagId: string) => {
    if (!sermon) return
    try {
      const result = await apiPatch<{ sermon: SermonRecord; tags: TagRecord[] }>(`/api/sermons/${sermon.id}`, { tagIds: tags.filter((t) => t.id !== tagId).map((t) => t.id) })
      setSermon(result.sermon)
      setTags(result.tags)
      toast.success('Tag removida.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível remover a tag.')
    }
  }

  const openVersions = async () => {
    try {
      const { versions: list } = await apiGet<{ versions: SermonVersionRecord[] }>(`/api/sermons/${id}/versions`)
      setVersions(list)
      setVersionsDialog(true)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao carregar versões.')
    }
  }

  const createVersion = async () => {
    if (!editor) return
    await saveNow(editor)
    try {
      await apiPost(`/api/sermons/${id}/versions`, { label: `Marco · ${formatDateTime(new Date())}` })
      const { versions: list } = await apiGet<{ versions: SermonVersionRecord[] }>(`/api/sermons/${id}/versions`)
      setVersions(list)
      toast.success('Versão salva com sucesso.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível salvar a versão.')
    }
  }

  const restoreVersion = async (versionId: string) => {
    try {
      const { sermon: restored } = await apiPatch<{ sermon: SermonRecord }>(`/api/sermons/${id}/versions`, { versionId })
      setSermon(restored)
      latestVersion.current = restored.version
      editor?.commands.setContent((restored.content ?? { type: 'doc', content: [{ type: 'paragraph' }] }) as unknown as TipTapNode, { emitUpdate: false })
      dirty.current = false
      setVersionsDialog(false)
      toast.success('Versão restaurada.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível restaurar a versão.')
    }
  }

  const openTemplates = async () => {
    try {
      const { templates: list } = await apiGet<{ templates: SermonTemplateRecord[] }>('/api/templates')
      setTemplates(list)
      setTemplatesDialog(true)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao carregar modelos.')
    }
  }

  const applyTemplate = (template: SermonTemplateRecord) => {
    if (!editor) return
    editor.commands.insertContent((template.content as unknown as TipTapNode) ?? { type: 'paragraph' })
    setTemplatesDialog(false)
    toast.success(`Modelo "${template.name}" inserido.`)
  }

  const saveAsTemplate = async () => {
    if (!editor || !sermon) return
    const name = window.prompt('Nome do novo modelo:', `${sermon.title} (modelo)`)
    if (!name?.trim()) return
    try {
      await apiPost('/api/templates', { name: name.trim(), description: `Criado a partir de ${sermon.title}`, content: editor.getJSON() })
      toast.success('Modelo salvo na sua biblioteca.')
      await openTemplates()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível salvar o modelo.')
    }
  }

  const doExport = async (format: 'docx' | 'pdf' | 'txt' | 'html') => {
    if (!editor || !sermon) return
    try {
      const options = { title: sermon.title, subtitle: sermon.subtitle, mainVerse: sermon.mainVerse, author: sermon.author, ...exportOptions }
      const blob = format === 'docx' ? await exportToDocx(editor.getJSON(), options)
        : format === 'pdf' ? await exportToPdf(editor.getJSON(), options)
          : format === 'txt' ? exportToTxt(editor.getJSON(), options)
            : exportToHtml(editor.getJSON(), options)
      const ext = format === 'docx' ? 'docx' : format === 'pdf' ? 'pdf' : format === 'txt' ? 'txt' : 'html'
      saveBlob(blob, `${slugify(sermon.title)}.${ext}`)
      toast.success(`Arquivo ${ext.toUpperCase()} gerado com sucesso.`)
      setExportDialog(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível exportar o sermão.')
    }
  }

  const replaceAll = () => {
    if (!editor || !findQuery) return
    const { state, view } = editor
    const tr = state.tr
    let total = 0
    state.doc.descendants((node, pos) => {
      if (!node.isText || !node.text) return
      const lower = node.text.toLowerCase()
      const needle = findQuery.toLowerCase()
      const from = 0
      let index = lower.indexOf(needle, from)
      while (index !== -1) {
        const start = pos + index
        tr.replaceWith(start, start + needle.length, state.schema.text(replaceQuery))
        total++
        index = lower.indexOf(needle, index + needle.length)
      }
    })
    if (total) {
      view.dispatch(tr)
      setFindCount(0)
      toast.success(`${total} ocorrência(s) substituída(s).`)
    } else toast.info('Nenhuma ocorrência encontrada.')
  }

  const findNext = () => {
    if (!editor || !findQuery) return
    const { state, view } = editor
    const from = state.selection.from
    const text = state.doc.textBetween(0, state.doc.content.size, '\n', '\n')
    const idx = text.toLowerCase().indexOf(findQuery.toLowerCase(), from)
    const pos = idx >= 0 ? idx : text.toLowerCase().indexOf(findQuery.toLowerCase())
    if (pos < 0) { toast.info('Texto não encontrado.'); return }
    const tr = state.tr.setSelection(TextSelection.create(state.doc, pos + 1))
    view.dispatch(tr)
    editor.commands.scrollIntoView()
  }

  const prepareOffline = async () => {
    if (!sermon) return
    setPreparing(true)
    try {
      await saveNow(editor)
      await cacheSermon(sermon)
      const cached = await prepareForMinistry([sermon.id])
      toast.success(`Sermão pronto para ministração offline (${cached} recurso(s) em cache).`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível preparar o sermão para offline.')
    } finally {
      setPreparing(false)
    }
  }

  const onScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget
    const max = el.scrollHeight - el.clientHeight
    const pct = max > 0 ? Math.min(100, Math.round((el.scrollTop / max) * 100)) : 100
    setProgress(pct)
    if (sermon && Date.now() - lastProgressPost.current > 5000) {
      lastProgressPost.current = Date.now()
      apiPost('/api/reading-progress', { targetType: 'SERMON', targetId: sermon.id, progressPercent: pct, scrollTop: el.scrollTop }).catch(() => undefined)
    }
  }

  if (loading) return <div className="space-y-4 p-6"><Skeleton className="h-12 w-2/3" /><Skeleton className="h-12 w-full" /><Skeleton className="h-[60vh] w-full" /></div>
  if (notFound || !sermon) return (
    <div className="flex flex-col items-center justify-center gap-4 p-16 text-center">
      <BookOpen className="h-12 w-12 text-muted-foreground" />
      <h1 className="text-xl font-semibold">Sermão não encontrado</h1>
      <Button asChild><Link href="/biblioteca">Voltar à biblioteca</Link></Button>
    </div>
  )

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col bg-background">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-3 py-2 sm:px-5">
        <Button variant="ghost" size="icon-sm" asChild title="Voltar à biblioteca"><Link href="/biblioteca"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <Input
          value={sermon.title}
          onChange={(e) => setSermon({ ...sermon, title: e.target.value })}
          onBlur={(e) => e.target.value.trim() !== sermon.title && updateMeta({ title: e.target.value.trim() || 'Sem título' })}
          className="h-9 min-w-[140px] flex-1 border-transparent bg-transparent px-2 text-base font-semibold shadow-none hover:border-border focus-visible:border-border"
          aria-label="Título do sermão"
        />
        <div className="flex items-center gap-1.5 text-xs">
          {saveState === 'salvando' && <><Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /><span className="hidden text-muted-foreground sm:inline">Salvando...</span></>}
          {saveState === 'pendente' && <><span className="h-2 w-2 rounded-full bg-amber-500" /><span className="hidden text-amber-600 sm:inline">Alterações pendentes</span></>}
          {saveState === 'salvo' && <><Check className="h-3.5 w-3.5 text-emerald-600" /><span className="hidden text-muted-foreground sm:inline">Salvo {lastSaved ? relativeDate(lastSaved) : ''}</span></>}
          {saveState === 'offline' && <><CloudOff className="h-3.5 w-3.5 text-amber-600" /><span className="hidden text-amber-600 sm:inline">Salvo offline</span></>}
          {saveState === 'erro' && <span className="font-medium text-destructive">Erro ao salvar</span>}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={() => setFindDialog(true)} title="Localizar e substituir"><Search className="h-4 w-4" /><span className="hidden lg:inline">Buscar</span></Button>
          <Button variant="outline" size="sm" onClick={openVersions} title="Histórico de versões"><History className="h-4 w-4" /><span className="hidden lg:inline">Versões</span></Button>
          <Button variant="outline" size="sm" onClick={openTemplates} title="Modelos"><FileCode2 className="h-4 w-4" /><span className="hidden lg:inline">Modelos</span></Button>
          <Button variant="outline" size="sm" onClick={() => setExportDialog(true)} title="Exportar"><Download className="h-4 w-4" /><span className="hidden sm:inline">Exportar</span></Button>
          <Button variant="outline" size="sm" onClick={prepareOffline} disabled={preparing} title="Preparar para ministração offline">
            {preparing ? <Loader2 className="h-4 w-4 animate-spin" /> : <WifiOff className="h-4 w-4" />}
            <span className="hidden xl:inline">Preparar offline</span>
          </Button>
          <Button variant="gold" size="sm" asChild><Link href={`/pulpito/${sermon.id}`}><MonitorPlay className="h-4 w-4" /> <span className="hidden sm:inline">Modo Púlpito</span></Link></Button>
          <Button variant="ghost" size="icon-sm" className="hidden lg:inline-flex" onClick={() => setMetaPanel((v) => !v)} title="Informações do sermão" aria-label="Painel de informações"><PanelRight className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setMobileMetaOpen(true)} title="Informações do sermão" aria-label="Informações do sermão"><PanelRight className="h-4 w-4" /></Button>
        </div>
      </div>

      {/* Barra de formatação */}
      {editor && (
        <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-card/70 px-2 py-1.5 sm:px-4">
          <ToolbarButton title="Desfazer" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}><Undo2 className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Refazer" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}><Redo2 className="h-4 w-4" /></ToolbarButton>
          <Separator />
          <select
            className="h-8 rounded-md border border-border bg-card px-1.5 text-xs"
            value={editor.getAttributes('textStyle').fontFamily ?? ''}
            onChange={(e) => e.target.value ? editor.chain().focus().setFontFamily(e.target.value).run() : editor.chain().focus().unsetFontFamily().run()}
            title="Fonte"
          >
            <option value="">Fonte</option>
            {FONT_FAMILIES.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <select
            className="h-8 rounded-md border border-border bg-card px-1.5 text-xs"
            value={editor.getAttributes('textStyle').fontSize ?? ''}
            onChange={(e) => e.target.value ? editor.chain().focus().setFontSize(e.target.value).run() : editor.chain().focus().unsetFontSize().run()}
            title="Tamanho da fonte"
          >
            <option value="">Tamanho</option>
            {FONT_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <Separator />
          <ToolbarButton title="Título 1" active={editor.isActive('heading', { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}><Heading1 className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Título 2" active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Título 3" active={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 className="h-4 w-4" /></ToolbarButton>
          <Separator />
          <ToolbarButton title="Negrito (Ctrl+B)" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><Bold className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Itálico (Ctrl+I)" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Sublinhado (Ctrl+U)" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}><Underline className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Tachado" active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Destacar" active={editor.isActive('highlight')} onClick={() => editor.chain().focus().toggleHighlight({ color: '#FDE047' }).run()}><Highlighter className="h-4 w-4" /></ToolbarButton>
          <label className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-md hover:bg-muted" title="Cor do texto">
            <Palette className="h-4 w-4" />
            <input type="color" className="absolute inset-0 opacity-0 cursor-pointer" value={editor.getAttributes('textStyle').color ?? '#0B1F3A'}
              onChange={(e) => editor.chain().focus().setColor(e.target.value).run()} />
          </label>
          <Separator />
          <ToolbarButton title="Alinhar à esquerda" active={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()}><AlignLeft className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Centralizar" active={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()}><AlignCenter className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Alinhar à direita" active={editor.isActive({ textAlign: 'right' })} onClick={() => editor.chain().focus().setTextAlign('right').run()}><AlignRight className="h-4 w-4" /></ToolbarButton>
          <Separator />
          <ToolbarButton title="Lista com marcadores" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}><List className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Lista numerada" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Citação" active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Bloco de código" active={editor.isActive('codeBlock')} onClick={() => editor.chain().focus().toggleCodeBlock().run()}><Code className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Linha divisória" onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Tabela 3x3" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><TableIcon className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Inserir link" onClick={() => { setLinkUrl(editor.getAttributes('link').href ?? ''); setLinkDialog(true) }}><Link2 className="h-4 w-4" /></ToolbarButton>
          <ToolbarButton title="Inserir imagem" onClick={() => setImageDialog(true)}><ImagePlus className="h-4 w-4" /></ToolbarButton>
          <Separator />
          <div className="relative">
            <Button variant="outline" size="sm" className="h-8 border-gold/50 text-xs text-accent-foreground" onClick={() => setOutlineOpen((v) => !v)}>
              <Sparkles className="h-3.5 w-3.5 text-gold" /> Blocos <ChevronDown className="h-3 w-3" />
            </Button>
            {outlineOpen && (
              <div className="absolute left-0 top-9 z-40 max-h-80 w-64 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-xl">
                <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Blocos ministeriais</p>
                {SERMON_BLOCKS.map((block) => (
                  <button key={block.type} type="button"
                    onClick={() => { editor.chain().focus().insertContent({ type: 'sermonBlock', attrs: { blockType: block.type, label: block.label }, content: [{ type: 'paragraph' }] }).run(); setOutlineOpen(false) }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs hover:bg-muted">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: block.color }} />
                    {block.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <Button variant="ghost" size="sm" className="ml-auto hidden h-8 text-xs text-muted-foreground md:inline-flex" onClick={createVersion}><Save className="h-3.5 w-3.5" /> Salvar marco</Button>
        </div>
      )}

      {/* Área de edição + painéis */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto" onScroll={onScroll}>
            <div className="mx-auto max-w-4xl py-3">
              {sermon.mainVerse && <p className="px-4 pt-4 text-center font-serif text-sm font-semibold text-gold sm:px-10">{sermon.mainVerse}</p>}
              <EditorContent editor={editor} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-border bg-card px-4 py-1.5 text-[11px] text-muted-foreground">
            <span>{words} palavras</span><span>·</span><span>{plainText.length} caracteres</span><span>·</span>
            <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> ~{minutes} min de leitura</span>
            <span>·</span><span>{topics.length} tópico(s)</span><span>·</span><span>v{sermon.version}</span>
            <span className="ml-auto">{progress}% lido</span>
          </div>
        </div>

        {metaPanel && (
          <aside className="hidden w-80 shrink-0 flex-col overflow-y-auto border-l border-border bg-card p-4 lg:flex">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Informações</h2>
              <Button variant="ghost" size="icon-sm" onClick={() => setMetaPanel(false)} aria-label="Fechar painel"><X className="h-4 w-4" /></Button>
            </div>
            <MetaFields key={sermon.id} sermon={sermon} folders={folders} tags={tags} allTags={allTags} detectedRefs={detectedRefs}
              onUpdate={updateMeta} onAddTag={addTag} onRemoveTag={removeTag} />
          </aside>
        )}
      </div>

      {/* Diálogo de informações em telas menores */}
      <Dialog open={mobileMetaOpen} onOpenChange={setMobileMetaOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg lg:hidden">
          <DialogHeader><DialogTitle>Informações do sermão</DialogTitle></DialogHeader>
          <div className="max-h-[70vh] overflow-y-auto pr-1">
            <MetaFields key={sermon.id} sermon={sermon} folders={folders} tags={tags} allTags={allTags} detectedRefs={detectedRefs}
              onUpdate={updateMeta} onAddTag={addTag} onRemoveTag={removeTag} />
          </div>
        </DialogContent>
      </Dialog>

      {/* Localizar / substituir */}
      <Dialog open={findDialog} onOpenChange={setFindDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Localizar e substituir</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="find">Localizar</Label><Input id="find" value={findQuery} onChange={(e) => { setFindQuery(e.target.value); setFindCount(countOccurrences(plainText, e.target.value)) }} placeholder="Palavra ou expressão" /></div>
            <div className="space-y-1.5"><Label htmlFor="replace">Substituir por</Label><Input id="replace" value={replaceQuery} onChange={(e) => setReplaceQuery(e.target.value)} placeholder="Novo texto" /></div>
            <p className="text-xs text-muted-foreground">{findCount} ocorrência(s) encontrada(s)</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => findNext()}>Próxima</Button>
              <Button onClick={replaceAll} disabled={!findQuery}>Substituir todas</Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Versões */}
      <Dialog open={versionsDialog} onOpenChange={setVersionsDialog}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Histórico de versões</DialogTitle><DialogDescription>Restaure um marco anterior ou salve um novo ponto de recuperação.</DialogDescription></DialogHeader>
          <Button variant="outline" size="sm" onClick={createVersion} className="w-fit"><Plus className="h-4 w-4" /> Salvar marco agora</Button>
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {versions.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Nenhum marco salvo ainda. O sistema cria versões automáticas periodicamente.</p>}
            {versions.map((v) => (
              <div key={v.id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{v.label || `Versão ${v.versionNumber}`}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(v.createdAt)} · {countWords(extractPlainText(v.content))} palavras</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => restoreVersion(v.id)}>Restaurar</Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Modelos */}
      <Dialog open={templatesDialog} onOpenChange={setTemplatesDialog}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Modelos de sermão</DialogTitle><DialogDescription>Insira uma estrutura pronta ou salve o conteúdo atual como modelo.</DialogDescription></DialogHeader>
          <Button variant="outline" size="sm" onClick={saveAsTemplate} className="w-fit"><Plus className="h-4 w-4" /> Salvar sermão atual como modelo</Button>
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {templates.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Você ainda não possui modelos.</p>}
            {templates.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                <div className="min-w-0"><p className="truncate text-sm font-medium">{t.name}</p><p className="truncate text-xs text-muted-foreground">{t.description || t.category || 'Modelo pessoal'}</p></div>
                <div className="flex gap-1.5">
                  <Button variant="gold" size="sm" onClick={() => applyTemplate(t)}>Inserir</Button>
                  <Button variant="ghost" size="icon-sm" onClick={async () => { await apiDelete(`/api/templates/${t.id}`); toast.success('Modelo excluído.'); openTemplates() }} title="Excluir modelo"><X className="h-4 w-4" /></Button>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Exportação */}
      <Dialog open={exportDialog} onOpenChange={setExportDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Exportar sermão</DialogTitle><DialogDescription>Escolha o formato e as opções de página.</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            {([['docx', 'Word (.docx)', FileText], ['pdf', 'PDF (.pdf)', FileText], ['txt', 'Texto (.txt)', FileCode2], ['html', 'HTML (.html)', FileCode2]] as const).map(([fmt, label, Icon]) => (
              <Button key={fmt} variant="outline" onClick={() => doExport(fmt)} className="h-14 flex-col gap-1"><Icon className="h-4 w-4 text-gold" />{label}</Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="space-y-1.5"><Label>Papel</Label><Select value={exportOptions.paperSize} onValueChange={(v) => setExportOptions((o) => ({ ...o, paperSize: v as 'A4' | 'LETTER' }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="A4">A4</SelectItem><SelectItem value="LETTER">Carta</SelectItem></SelectContent></Select></div>
            <div className="space-y-1.5"><Label>Margem (mm)</Label><Input type="number" min={10} max={40} value={exportOptions.marginMm} onChange={(e) => setExportOptions((o) => ({ ...o, marginMm: Number(e.target.value) }))} /></div>
            <div className="space-y-1.5"><Label>Cabeçalho</Label><Input value={exportOptions.header} onChange={(e) => setExportOptions((o) => ({ ...o, header: e.target.value }))} placeholder="Nome da igreja" /></div>
            <div className="space-y-1.5"><Label>Rodapé</Label><Input value={exportOptions.footer} onChange={(e) => setExportOptions((o) => ({ ...o, footer: e.target.value }))} placeholder="Púlpito Pro" /></div>
          </div>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={exportOptions.pageNumbers} onCheckedChange={(v) => setExportOptions((o) => ({ ...o, pageNumbers: v === true }))} /> Incluir número de páginas</label>
        </DialogContent>
      </Dialog>

      {/* Link */}
      <Dialog open={linkDialog} onOpenChange={setLinkDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Inserir link</DialogTitle></DialogHeader>
          <Input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://..." />
          <DialogFooter>
            {editor?.isActive('link') && <Button variant="destructive" onClick={() => { editor.chain().focus().unsetLink().run(); setLinkDialog(false) }}>Remover</Button>}
            <Button onClick={() => { if (linkUrl.trim()) editor?.chain().focus().extendMarkRange('link').setLink({ href: linkUrl.trim() }).run(); setLinkDialog(false) }}>Aplicar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Imagem */}
      <Dialog open={imageDialog} onOpenChange={setImageDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Inserir imagem</DialogTitle><DialogDescription>Informe uma URL ou envie um arquivo do dispositivo (até 2 MB).</DialogDescription></DialogHeader>
          <Input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://exemplo.com/imagem.png" />
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><span>ou</span>
            <label className="cursor-pointer rounded-md border border-border px-3 py-1.5 font-medium text-foreground hover:bg-muted">
              Escolher arquivo
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                if (file.size > 2 * 1024 * 1024) { toast.error('Imagem muito grande (máx. 2 MB).'); return }
                const reader = new FileReader()
                reader.onload = () => { editor?.chain().focus().setImage({ src: String(reader.result), alt: file.name }).run(); setImageDialog(false) }
                reader.readAsDataURL(file)
              }} />
            </label>
          </div>
          <DialogFooter><Button onClick={() => { if (imageUrl.trim()) editor?.chain().focus().setImage({ src: imageUrl.trim() }).run(); setImageDialog(false) }}>Inserir</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ToolbarButton({ children, title, active, disabled, onClick }: {
  children: React.ReactNode; title: string; active?: boolean; disabled?: boolean; onClick: () => void
}) {
  return (
    <button type="button" title={title} aria-label={title} disabled={disabled} onClick={onClick}
      className={cn('flex h-8 w-8 items-center justify-center rounded-md transition-colors disabled:opacity-40',
        active ? 'bg-accent text-gold' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
      {children}
    </button>
  )
}

function Separator() { return <span className="mx-1 h-5 w-px bg-border" /> }

function MetaFields({ sermon, folders, tags, allTags, detectedRefs, onUpdate, onAddTag, onRemoveTag }: {
  sermon: SermonRecord
  folders: FolderRecord[]
  tags: TagRecord[]
  allTags: TagRecord[]
  detectedRefs: Array<{ display: string; text: string }>
  onUpdate: (patch: Partial<SermonRecord>) => void
  onAddTag: (name: string) => void
  onRemoveTag: (id: string) => void
}) {
  const [tagInput, setTagInput] = React.useState('')
  const [meta, setMeta] = React.useState({
    subtitle: sermon.subtitle ?? '', mainVerse: sermon.mainVerse ?? '', theme: sermon.theme ?? '',
    bibleBook: sermon.bibleBook ?? '', category: sermon.category ?? '', author: sermon.author ?? '', notes: sermon.notes ?? '',
  })
  const field = (key: keyof typeof meta) => ({
    value: meta[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setMeta((m) => ({ ...m, [key]: e.target.value })),
    onBlur: () => onUpdate({ [key]: meta[key].trim() || null } as Partial<SermonRecord>),
  })

  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-1.5"><Label>Subtítulo</Label><Input {...field('subtitle')} placeholder="Subtítulo da mensagem" /></div>
      <div className="space-y-1.5"><Label>Versículo principal</Label><Input {...field('mainVerse')} placeholder="Ex.: João 3.16" /></div>
      <div className="space-y-1.5"><Label>Tema</Label><Input {...field('theme')} /></div>
      <div className="space-y-1.5">
        <Label>Livro bíblico</Label>
        <Select value={meta.bibleBook || '__none'} onValueChange={(v) => { onUpdate({ bibleBook: v === '__none' ? null : v }); setMeta((m) => ({ ...m, bibleBook: v === '__none' ? '' : v })) }}>
          <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
          <SelectContent><SelectItem value="__none">Nenhum</SelectItem>{BIBLE_BOOKS.map((b) => <SelectItem key={b.n} value={b.name}>{b.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Status</Label>
        <Select value={sermon.status} onValueChange={(v) => onUpdate({ status: v as SermonStatus })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(SERMON_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Tipo</Label>
        <Select value={sermon.sermonType} onValueChange={(v) => onUpdate({ sermonType: v as SermonRecord['sermonType'] })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(SERMON_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Pasta</Label>
        <Select value={sermon.folderId || '__root'} onValueChange={(v) => onUpdate({ folderId: v === '__root' ? null : v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="__root">Sem pasta</SelectItem>{folders.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5"><Label>Categoria</Label><Input {...field('category')} /></div>
        <div className="space-y-1.5"><Label>Autor</Label><Input {...field('author')} /></div>
      </div>
      <div className="space-y-1.5"><Label>Minutos estimados</Label><Input type="number" min={1} max={480} defaultValue={sermon.estimatedMinutes} onBlur={(e) => onUpdate({ estimatedMinutes: Math.max(1, Number(e.target.value) || 1) })} /></div>
      <div className="space-y-1.5">
        <Label>Tags</Label>
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <Badge key={t.id} variant="gold" className="gap-1"><span className="h-1.5 w-1.5 rounded-full" style={{ background: t.color }} />{t.name}<button type="button" onClick={() => onRemoveTag(t.id)} aria-label={`Remover ${t.name}`}><X className="h-3 w-3" /></button></Badge>
          ))}
        </div>
        <div className="flex gap-1.5">
          <Input list="sermon-tags" className="h-8 text-xs" value={tagInput} onChange={(e) => setTagInput(e.target.value)} placeholder="Nova tag" />
          <Button size="sm" variant="outline" onClick={() => { onAddTag(tagInput); setTagInput('') }}><Plus className="h-3.5 w-3.5" /></Button>
        </div>
        <datalist id="sermon-tags">{allTags.map((t) => <option key={t.id} value={t.name} />)}</datalist>
      </div>
      <div className="space-y-1.5"><Label>Anotações privadas</Label><Textarea {...field('notes')} className="min-h-[90px] text-xs" placeholder="Lembretes para a ministração..." /></div>
      {detectedRefs.length > 0 && (
        <div className="space-y-2 border-t border-border pt-3">
          <Label>Referências detectadas</Label>
          {detectedRefs.map((r) => (
            <details key={r.display} className="rounded-lg border border-border p-2 text-xs">
              <summary className="cursor-pointer font-medium text-gold">{r.display}</summary>
              <p className="mt-2 whitespace-pre-line font-serif text-muted-foreground">{r.text}</p>
            </details>
          ))}
        </div>
      )}
      <p className="text-[11px] text-muted-foreground">Criado em {formatDateTime(sermon.createdAt)} · v{sermon.version}</p>
    </div>
  )
}

function countOccurrences(text: string, needle: string): number {
  if (!needle) return 0
  const clean = text.toLowerCase()
  const term = needle.toLowerCase()
  let count = 0
  let idx = clean.indexOf(term)
  while (idx !== -1) { count++; idx = clean.indexOf(term, idx + term.length) }
  return count
}

function slugify(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'sermao'
}
