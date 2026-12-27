'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ArrowRight, LayoutTemplate, Loader2, Plus, Trash2 } from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { apiDelete, apiGet, apiPost, ApiClientError } from '@/lib/client/api'
import { countWords, emptyDocument, extractPlainText } from '@/lib/documents/tiptap-utils'
import type { SermonRecord, SermonTemplateRecord } from '@/lib/types'

export default function TemplatesPage() {
  const router = useRouter()
  const [templates, setTemplates] = React.useState<SermonTemplateRecord[]>([])
  const [sermons, setSermons] = React.useState<SermonRecord[]>([])
  const [loading, setLoading] = React.useState(true)
  const [dialog, setDialog] = React.useState(false)
  const [form, setForm] = React.useState({ name: '', description: '', category: '', sourceSermonId: '' })
  const [saving, setSaving] = React.useState(false)
  const [usingId, setUsingId] = React.useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = React.useState<SermonTemplateRecord | null>(null)

  const load = React.useCallback(async () => {
    try {
      const [t, s] = await Promise.all([
        apiGet<{ templates: SermonTemplateRecord[] }>('/api/templates'),
        apiGet<{ sermons: SermonRecord[] }>('/api/sermons?limite=300'),
      ])
      setTemplates(t.templates)
      setSermons(s.sermons)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao carregar os modelos.')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void (async () => { await load() })()
  }, [load])

  const openCreate = () => {
    setForm({ name: '', description: '', category: '', sourceSermonId: '' })
    setDialog(true)
  }

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      let content: Record<string, unknown> = emptyDocument() as unknown as Record<string, unknown>
      if (form.sourceSermonId) {
        const source = sermons.find((s) => s.id === form.sourceSermonId)
        if (source) content = source.content
      }
      await apiPost('/api/templates', {
        name: form.name.trim(),
        description: form.description.trim() || null,
        category: form.category.trim() || null,
        content,
      })
      toast.success('Modelo criado.')
      setDialog(false)
      await load()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível criar o modelo.')
    } finally {
      setSaving(false)
    }
  }

  const applyTemplate = async (template: SermonTemplateRecord) => {
    setUsingId(template.id)
    try {
      const { sermon } = await apiPost<{ sermon: SermonRecord }>('/api/sermons', {
        title: `Nova mensagem — ${template.name}`,
        content: template.content,
        status: 'RASCUNHO',
      })
      toast.success('Sermão criado a partir do modelo.')
      router.push(`/sermon/${sermon.id}`)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível criar o sermão.')
    } finally {
      setUsingId(null)
    }
  }

  const remove = async () => {
    if (!confirmDelete) return
    try {
      await apiDelete(`/api/templates/${confirmDelete.id}`)
      toast.success('Modelo excluído.')
      setConfirmDelete(null)
      await load()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível excluir o modelo.')
    }
  }

  return (
    <div className="mx-auto max-w-[1100px] p-4 sm:p-6 lg:p-8">
      <PageHeader title="Modelos de sermão" description="Estruturas reutilizáveis de mensagens para agilizar sua preparação."
        actions={<Button className="gold" onClick={openCreate}><Plus className="h-4 w-4" /> Novo modelo</Button>} />

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-40 rounded-xl" />)}</div>
      ) : templates.length === 0 ? (
        <EmptyState icon={LayoutTemplate} title="Nenhum modelo ainda"
          description="Crie um modelo em branco ou transforme um sermão existente em estrutura reutilizável."
          action={<Button className="gold" onClick={openCreate}><Plus className="h-4 w-4" /> Criar modelo</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {templates.map((tpl) => {
            const words = countWords(extractPlainText(tpl.content))
            return (
              <div key={tpl.id} className="flex flex-col rounded-xl border border-border bg-card p-5 card-shadow">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-gold/10 dark:text-gold">
                    <LayoutTemplate className="h-5 w-5" />
                  </div>
                  <div className="flex gap-1.5">
                    {tpl.isDefault && <Badge variant="gold">Padrão</Badge>}
                    {tpl.category && <Badge variant="outline">{tpl.category}</Badge>}
                  </div>
                </div>
                <h2 className="mt-3 text-base font-semibold">{tpl.name}</h2>
                {tpl.description && <p className="mt-1 text-xs text-muted-foreground">{tpl.description}</p>}
                <p className="mt-auto pt-4 text-xs text-muted-foreground">{words} palavras · criado em {new Date(tpl.createdAt).toLocaleDateString('pt-BR')}</p>
                <div className="mt-4 flex gap-2">
                  <Button className="gold flex-1" disabled={usingId === tpl.id} onClick={() => applyTemplate(tpl)}>
                    {usingId === tpl.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />} Usar modelo
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => setConfirmDelete(tpl)} title="Excluir modelo" aria-label="Excluir modelo">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Novo modelo</DialogTitle><DialogDescription>Crie uma estrutura em branco ou baseie-se no conteúdo de um sermão existente.</DialogDescription></DialogHeader>
          <form onSubmit={create} className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="tpl-name">Nome *</Label><Input id="tpl-name" required maxLength={120} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Ex.: Esqueleto expositivo" /></div>
            <div className="space-y-1.5"><Label htmlFor="tpl-cat">Categoria</Label><Input id="tpl-cat" maxLength={80} value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} placeholder="Ex.: Expositivo" /></div>
            <div className="space-y-1.5"><Label htmlFor="tpl-desc">Descrição</Label><Textarea id="tpl-desc" className="min-h-[70px]" maxLength={500} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>Conteúdo base</Label>
              <Select value={form.sourceSermonId || '__blank'} onValueChange={(v) => setForm((f) => ({ ...f, sourceSermonId: v === '__blank' ? '' : v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__blank">Documento em branco</SelectItem>
                  {sermons.map((s) => <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(false)}>Cancelar</Button>
              <Button type="submit" className="gold" disabled={saving}>{saving ? 'Salvando...' : 'Criar modelo'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Excluir modelo?" description={confirmDelete?.name} confirmLabel="Excluir" destructive onConfirm={remove} />
    </div>
  )
}
