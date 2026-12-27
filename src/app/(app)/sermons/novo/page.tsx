'use client'

import * as React from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { ArrowLeft, Loader2, Sparkles } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SERMON_TYPES } from '@/components/status-badge'
import { apiGet, apiPost, ApiClientError } from '@/lib/client/api'
import { htmlToJson, emptyDocument, type TipTapNode } from '@/lib/documents/tiptap-utils'
import { BIBLE_BOOKS } from '@/lib/bible/books'
import type { FolderRecord, SermonTemplateRecord, SermonRecord } from '@/lib/types'

export default function NewSermonPage() {
  const router = useRouter()
  const search = useSearchParams()
  const [form, setForm] = React.useState({
    title: '',
    subtitle: '',
    mainVerse: '',
    theme: '',
    bibleBook: '',
    sermonType: 'EXPOSITIVO',
    folderId: search.get('pasta') || '',
    templateId: '',
    pasteText: '',
  })
  const [folders, setFolders] = React.useState<FolderRecord[]>([])
  const [templates, setTemplates] = React.useState<SermonTemplateRecord[]>([])
  const [loading, setLoading] = React.useState(false)

  React.useEffect(() => {
    apiGet<{ folders: FolderRecord[] }>('/api/folders?todas=1').then((r) => setFolders(r.folders)).catch(() => undefined)
    apiGet<{ templates: SermonTemplateRecord[] }>('/api/templates').then((r) => setTemplates(r.templates)).catch(() => undefined)
  }, [])

  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }))
  const folderDepth = (folder: FolderRecord): number => {
    let depth = 0
    let parentId = folder.parentId
    const seen = new Set<string>()
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId)
      depth++
      parentId = folders.find((f) => f.id === parentId)?.parentId ?? null
    }
    return depth
  }

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    try {
      const template = templates.find((t) => t.id === form.templateId)
      let content: TipTapNode = template ? (template.content as unknown as TipTapNode) : emptyDocument()
      if (form.pasteText.trim()) {
        const pasted = htmlToJson(form.pasteText.replace(/\r?\n/g, '<br />'))
        if (template) content = { ...content, content: [...(content.content ?? []), ...(pasted.content ?? [])] }
        else content = pasted
      }
      const { sermon } = await apiPost<{ sermon: SermonRecord }>('/api/sermons', {
        title: form.title.trim() || 'Novo sermão',
        subtitle: form.subtitle.trim() || null,
        mainVerse: form.mainVerse.trim() || null,
        theme: form.theme.trim() || null,
        bibleBook: form.bibleBook || null,
        sermonType: form.sermonType,
        folderId: form.folderId || null,
        content,
      })
      toast.success('Sermão criado. Bons estudos!')
      router.push(`/sermon/${sermon.id}`)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível criar o sermão.')
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Novo sermão"
        description="Defina os dados iniciais e comece a elaborar sua mensagem."
        actions={<Button variant="outline" onClick={() => router.back()}><ArrowLeft className="h-4 w-4" /> Voltar</Button>}
      />
      <form onSubmit={onSubmit} className="space-y-5">
        <Card>
          <CardHeader><CardTitle>Informações da mensagem</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="title">Título *</Label>
              <Input id="title" required autoFocus maxLength={200} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex.: A graça que basta" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="subtitle">Subtítulo</Label>
              <Input id="subtitle" maxLength={240} value={form.subtitle} onChange={(e) => set('subtitle', e.target.value)} placeholder="Ex.: Estudo em 2 Coríntios 12" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="mainVerse">Versículo principal</Label>
                <Input id="mainVerse" maxLength={160} value={form.mainVerse} onChange={(e) => set('mainVerse', e.target.value)} placeholder="Ex.: 2 Coríntios 12.9" />
              </div>
              <div className="space-y-1.5">
                <Label>Livro bíblico</Label>
                <Select value={form.bibleBook || '__none'} onValueChange={(v) => set('bibleBook', v === '__none' ? '' : v)}>
                  <SelectTrigger><SelectValue placeholder="Selecione (opcional)" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">Nenhum</SelectItem>
                    {BIBLE_BOOKS.map((b) => <SelectItem key={b.n} value={b.name}>{b.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Tipo de sermão</Label>
                <Select value={form.sermonType} onValueChange={(v) => set('sermonType', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(SERMON_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Pasta</Label>
                <Select value={form.folderId || '__root'} onValueChange={(v) => set('folderId', v === '__root' ? '' : v)}>
                  <SelectTrigger><SelectValue placeholder="Raiz" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__root">Sem pasta (raiz)</SelectItem>
                    {folders.map((f) => <SelectItem key={f.id} value={f.id}>{'— '.repeat(folderDepth(f))}{f.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Modelo</Label>
                <Select value={form.templateId || '__none'} onValueChange={(v) => set('templateId', v === '__none' ? '' : v)}>
                  <SelectTrigger><SelectValue placeholder="Em branco" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">Em branco</SelectItem>
                    {templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="theme">Tema</Label>
              <Input id="theme" maxLength={160} value={form.theme} onChange={(e) => set('theme', e.target.value)} placeholder="Ex.: Graça, fé e perseverança" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Conteúdo inicial (opcional)</CardTitle></CardHeader>
          <CardContent>
            <Label htmlFor="pasteText">Cole um rascunho em texto simples</Label>
            <Textarea
              id="pasteText"
              className="mt-1.5 min-h-[160px] font-serif"
              value={form.pasteText}
              onChange={(e) => set('pasteText', e.target.value)}
              placeholder="Você pode colar aqui um esboço ou rascunho e editá-lo depois com todos os recursos do editor..."
            />
            <p className="mt-2 text-xs text-muted-foreground">O texto será convertido em parágrafos editáveis. Você poderá reorganizá-lo em blocos ministeriais no editor.</p>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>Cancelar</Button>
          <Button type="submit" className="gold" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Sparkles className="h-4 w-4" /> Criar e abrir editor</>}
          </Button>
        </div>
      </form>
    </div>
  )
}
