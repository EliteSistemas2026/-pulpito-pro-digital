'use client'

import * as React from 'react'
import Link from 'next/link'
import { useTheme } from 'next-themes'
import { toast } from 'sonner'
import {
  Archive, CheckCircle2, CloudOff, Download, KeyRound, Loader2,
  Monitor, Moon, Save, ShieldCheck, Sun, Upload, User,
} from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { apiGet, apiPatch, apiPost, ApiClientError, downloadFile } from '@/lib/client/api'
import { formatBytes, formatDateTime } from '@/lib/utils'
import type { BackupRecord, UserSettingsRecord } from '@/lib/types'

interface SettingsData {
  settings: UserSettingsRecord
  user: { name: string; email: string; ministerialName: string | null; church: string | null; image: string | null } | null
  capabilities: { googleAuth: boolean; emailRecovery: boolean; blobStorage: boolean }
}

export default function SettingsPage() {
  const { setTheme } = useTheme()
  const [data, setData] = React.useState<SettingsData | null>(null)
  const [backups, setBackups] = React.useState<BackupRecord[]>([])
  const [loading, setLoading] = React.useState(true)
  const [savingProfile, setSavingProfile] = React.useState(false)
  const [savingPrefs, setSavingPrefs] = React.useState(false)
  const [savingPassword, setSavingPassword] = React.useState(false)
  const [exporting, setExporting] = React.useState<string | null>(null)
  const [importing, setImporting] = React.useState(false)
  const [profile, setProfile] = React.useState({ name: '', ministerialName: '', church: '' })
  const [prefs, setPrefs] = React.useState({ theme: 'system', defaultFontSize: 18, editorFont: 'serif', defaultPreachMinutes: 40, teleprompterSpeed: 35, autosaveDelayMs: 1200 })
  const [passwords, setPasswords] = React.useState({ currentPassword: '', newPassword: '', confirm: '' })
  const fileRef = React.useRef<HTMLInputElement | null>(null)

  const load = React.useCallback(async () => {
    try {
      const [res, b] = await Promise.all([
        apiGet<SettingsData>('/api/settings'),
        apiGet<{ backups: BackupRecord[] }>('/api/backup/records').catch(() => ({ backups: [] as BackupRecord[] })),
      ])
      setData(res)
      setBackups(b.backups)
      setProfile({
        name: res.user?.name ?? '',
        ministerialName: res.user?.ministerialName ?? '',
        church: res.user?.church ?? '',
      })
      setPrefs({
        theme: res.settings.theme ?? 'system',
        defaultFontSize: res.settings.defaultFontSize ?? 18,
        editorFont: res.settings.editorFont ?? 'serif',
        defaultPreachMinutes: res.settings.defaultPreachMinutes ?? 40,
        teleprompterSpeed: res.settings.teleprompterSpeed ?? 35,
        autosaveDelayMs: res.settings.autosaveDelayMs ?? 1200,
      })
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Falha ao carregar as configurações.')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void (async () => { await load() })()
  }, [load])

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingProfile(true)
    try {
      await apiPatch('/api/settings', {
        name: profile.name.trim(),
        ministerialName: profile.ministerialName.trim() || null,
        church: profile.church.trim() || null,
      })
      toast.success('Perfil atualizado.')
      await load()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível atualizar o perfil.')
    } finally {
      setSavingProfile(false)
    }
  }

  const savePrefs = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingPrefs(true)
    try {
      await apiPatch('/api/settings', prefs)
      setTheme(prefs.theme)
      toast.success('Preferências salvas.')
      await load()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível salvar as preferências.')
    } finally {
      setSavingPrefs(false)
    }
  }

  const changeTheme = (value: string) => {
    setPrefs((p) => ({ ...p, theme: value }))
    setTheme(value)
  }

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (passwords.newPassword !== passwords.confirm) {
      toast.error('A confirmação da nova senha não confere.')
      return
    }
    setSavingPassword(true)
    try {
      await apiPost('/api/auth/change-password', {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      })
      setPasswords({ currentPassword: '', newPassword: '', confirm: '' })
      toast.success('Senha alterada com sucesso.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível alterar a senha.')
    } finally {
      setSavingPassword(false)
    }
  }

  const exportBackup = async (format: 'json' | 'zip') => {
    setExporting(format)
    try {
      await downloadFile(`/api/backup/export?formato=${format}`, `pulpito-pro-backup-${new Date().toISOString().slice(0, 10)}.${format}`)
      toast.success(`Backup ${format.toUpperCase()} gerado com sucesso.`)
      const b = await apiGet<{ backups: BackupRecord[] }>('/api/backup/records')
      setBackups(b.backups)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível gerar o backup.')
    } finally {
      setExporting(null)
    }
  }

  const importBackup = async (file: File) => {
    setImporting(true)
    try {
      const isZip = file.name.toLowerCase().endsWith('.zip')
      let result: { restored: Record<string, number>; skipped: number }
      if (isZip) {
        const response = await fetch('/api/backup/import', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/zip', 'x-backup-format': 'zip' },
          body: file,
        })
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}))
          throw new ApiClientError(payload.error ?? 'Falha ao importar backup.', response.status, payload.code)
        }
        result = await response.json()
      } else {
        const json = JSON.parse(await file.text()) as unknown
        result = await apiPost('/api/backup/import', json)
      }
      const total = Object.values(result.restored).reduce((sum, n) => sum + n, 0)
      toast.success(`Backup importado: ${total} registro(s) restaurado(s), ${result.skipped} ignorado(s).`)
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Arquivo de backup inválido.')
    } finally {
      setImporting(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="mx-auto max-w-[1000px] p-4 sm:p-6 lg:p-8">
      <PageHeader title="Configurações" description="Perfil ministerial, preferências de edição, segurança e backups da sua biblioteca." />

      {loading ? (
        <div className="space-y-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)}</div>
      ) : (
        <div className="space-y-6">
          <section className="rounded-xl border border-border bg-card p-5 card-shadow">
            <h2 className="flex items-center gap-2 text-base font-semibold"><User className="h-4 w-4 text-gold" /> Perfil</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Seus dados são privados e isolados por conta.</p>
            <form onSubmit={saveProfile} className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="set-name">Nome *</Label><Input id="set-name" required minLength={2} value={profile.name} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} /></div>
              <div className="space-y-1.5"><Label htmlFor="set-email">E-mail</Label><Input id="set-email" value={data?.user?.email ?? ''} disabled /></div>
              <div className="space-y-1.5"><Label htmlFor="set-ministerial">Nome ministerial</Label><Input id="set-ministerial" value={profile.ministerialName} onChange={(e) => setProfile((p) => ({ ...p, ministerialName: e.target.value }))} placeholder="Ex.: Pr. João Silva" /></div>
              <div className="space-y-1.5"><Label htmlFor="set-church">Igreja</Label><Input id="set-church" value={profile.church} onChange={(e) => setProfile((p) => ({ ...p, church: e.target.value }))} /></div>
              <div className="sm:col-span-2"><Button type="submit" className="gold" disabled={savingProfile}>{savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar perfil</Button></div>
            </form>
          </section>

          <section className="rounded-xl border border-border bg-card p-5 card-shadow">
            <h2 className="flex items-center gap-2 text-base font-semibold"><Monitor className="h-4 w-4 text-gold" /> Preferências</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Aplicadas ao editor, ao modo púlpito e à interface.</p>
            <form onSubmit={savePrefs} className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label>Tema da interface</Label>
                <Select value={prefs.theme} onValueChange={changeTheme}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="light"><span className="inline-flex items-center gap-1.5"><Sun className="h-3.5 w-3.5" /> Claro</span></SelectItem>
                    <SelectItem value="dark"><span className="inline-flex items-center gap-1.5"><Moon className="h-3.5 w-3.5" /> Escuro</span></SelectItem>
                    <SelectItem value="system"><span className="inline-flex items-center gap-1.5"><Monitor className="h-3.5 w-3.5" /> Automático (sistema)</span></SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>Fonte do editor</Label>
                <Select value={prefs.editorFont} onValueChange={(v) => setPrefs((p) => ({ ...p, editorFont: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="serif">Serifada (leitura)</SelectItem>
                    <SelectItem value="sans">Sem serifa (moderna)</SelectItem>
                    <SelectItem value="mono">Monoespaçada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label htmlFor="set-font">Tamanho da fonte do editor: {prefs.defaultFontSize}px</Label><Input id="set-font" type="range" min={14} max={28} value={prefs.defaultFontSize} onChange={(e) => setPrefs((p) => ({ ...p, defaultFontSize: Number(e.target.value) }))} /></div>
              <div className="space-y-1.5"><Label htmlFor="set-minutes">Duração padrão da mensagem: {prefs.defaultPreachMinutes} min</Label><Input id="set-minutes" type="number" min={5} max={180} value={prefs.defaultPreachMinutes} onChange={(e) => setPrefs((p) => ({ ...p, defaultPreachMinutes: Number(e.target.value) }))} /></div>
              <div className="space-y-1.5"><Label htmlFor="set-speed">Velocidade do teleprompter: {prefs.teleprompterSpeed} px/s</Label><Input id="set-speed" type="range" min={10} max={120} value={prefs.teleprompterSpeed} onChange={(e) => setPrefs((p) => ({ ...p, teleprompterSpeed: Number(e.target.value) }))} /></div>
              <div className="space-y-1.5"><Label htmlFor="set-autosave">Intervalo de autosave: {(prefs.autosaveDelayMs / 1000).toFixed(1)} s</Label><Input id="set-autosave" type="range" min={400} max={5000} step={200} value={prefs.autosaveDelayMs} onChange={(e) => setPrefs((p) => ({ ...p, autosaveDelayMs: Number(e.target.value) }))} /></div>
              <div className="sm:col-span-2"><Button type="submit" className="gold" disabled={savingPrefs}>{savingPrefs ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar preferências</Button></div>
            </form>
          </section>

          <section className="rounded-xl border border-border bg-card p-5 card-shadow">
            <h2 className="flex items-center gap-2 text-base font-semibold"><Archive className="h-4 w-4 text-gold" /> Backup e restauração</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Exporte sua biblioteca completa em JSON ou ZIP e restaure quando precisar.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" disabled={exporting !== null} onClick={() => exportBackup('json')}>
                {exporting === 'json' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Exportar JSON
              </Button>
              <Button variant="outline" disabled={exporting !== null} onClick={() => exportBackup('zip')}>
                {exporting === 'zip' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Exportar ZIP
              </Button>
              <input ref={fileRef} type="file" accept=".json,.zip,application/json,application/zip" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void importBackup(f) }} />
              <Button variant="outline" disabled={importing} onClick={() => fileRef.current?.click()}>
                {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Importar backup
              </Button>
              <Button variant="ghost" asChild><Link href="/offline"><CloudOff className="h-4 w-4" /> Gerenciar offline</Link></Button>
            </div>
            {backups.length > 0 && (
              <div className="mt-4 space-y-1.5 border-t border-border pt-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Últimos backups</p>
                {backups.slice(0, 5).map((b) => (
                  <div key={b.id} className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline">{b.format}</Badge>
                    <span>{b.itemCount} itens · {formatBytes(b.sizeBytes)}</span>
                    <span>{formatDateTime(b.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card p-5 card-shadow">
            <h2 className="flex items-center gap-2 text-base font-semibold"><KeyRound className="h-4 w-4 text-gold" /> Segurança</h2>
            <form onSubmit={changePassword} className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="pw-current">Senha atual</Label><Input id="pw-current" type="password" required value={passwords.currentPassword} onChange={(e) => setPasswords((p) => ({ ...p, currentPassword: e.target.value }))} /></div>
              <div className="space-y-1.5"><Label htmlFor="pw-new">Nova senha (mín. 8 caracteres e 1 número)</Label><Input id="pw-new" type="password" required minLength={8} value={passwords.newPassword} onChange={(e) => setPasswords((p) => ({ ...p, newPassword: e.target.value }))} /></div>
              <div className="space-y-1.5"><Label htmlFor="pw-confirm">Confirmar nova senha</Label><Input id="pw-confirm" type="password" required minLength={8} value={passwords.confirm} onChange={(e) => setPasswords((p) => ({ ...p, confirm: e.target.value }))} /></div>
              <div className="flex items-end"><Button type="submit" className="gold" disabled={savingPassword}>{savingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Alterar senha</Button></div>
            </form>
          </section>

          <section className="rounded-xl border border-border bg-card p-5 card-shadow">
            <h2 className="text-base font-semibold">Serviços integrados</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Recursos que dependem de credenciais externas configuradas no ambiente de produção.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {[
                { label: 'Login com Google', enabled: data?.capabilities.googleAuth },
                { label: 'Recuperação por e-mail', enabled: data?.capabilities.emailRecovery },
                { label: 'Armazenamento Vercel Blob', enabled: data?.capabilities.blobStorage },
              ].map((c) => (
                <div key={c.label} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs">
                  <span>{c.label}</span>
                  {c.enabled ? <Badge variant="gold" className="gap-1"><CheckCircle2 className="h-3 w-3" /> Ativo</Badge> : <Badge variant="outline">Não configurado</Badge>}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
