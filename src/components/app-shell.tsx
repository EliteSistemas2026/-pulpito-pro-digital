'use client'

import * as React from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { useTheme } from 'next-themes'
import { toast } from 'sonner'
import {
  BookOpen, CalendarDays, ChevronsLeft, ChevronsRight, CloudOff, Download,
  FileText, FolderOpen, History, Home, BookMarked, Menu, MonitorPlay,
  Search, Settings, Star, Sun, Moon, Trash2, User, LogOut, Wifi, LayoutTemplate, Sparkles,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useOnlineStatus } from '@/hooks/use-online-status'
import { clearOfflineData } from '@/lib/offline/db'
import { syncOfflineQueue } from '@/lib/offline/sync'

const NAV = [
  { href: '/', label: 'Painel', icon: Home },
  { href: '/biblioteca', label: 'Biblioteca', icon: FolderOpen },
  { href: '/pulpito', label: 'Modo Púlpito', icon: MonitorPlay },
  { href: '/biblia', label: 'Bíblia', icon: BookOpen },
  { href: '/documentos', label: 'Documentos', icon: FileText },
  { href: '/agenda', label: 'Agenda', icon: CalendarDays },
  { href: '/historico', label: 'Histórico', icon: History },
  { href: '/favoritos', label: 'Favoritos', icon: Star },
  { href: '/modelos', label: 'Modelos', icon: LayoutTemplate },
  { href: '/pesquisa', label: 'Pesquisa', icon: Search },
  { href: '/lixeira', label: 'Lixeira', icon: Trash2 },
]

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function subscribeStorage(callback: () => void): () => void {
  window.addEventListener('storage', callback)
  return () => window.removeEventListener('storage', callback)
}
const getCollapsedSnapshot = () => localStorage.getItem('pulpito:sidebar-collapsed') === '1'
const getIosSnapshot = () => /iPad|iPhone|iPod/.test(navigator.userAgent)
const getServerFalse = () => false

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <Link href="/" className={cn('flex items-center gap-3 rounded-lg px-2 py-1.5 transition-opacity hover:opacity-90', collapsed && 'justify-center px-0')}>
      <img src="/brand/logo.png" alt="Púlpito Pro Digital" className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-gold/50" />
      {!collapsed && (
        <div className="min-w-0">
          <div className="truncate text-[15px] font-bold tracking-tight text-white">Púlpito Pro</div>
          <div className="text-[10px] font-medium uppercase tracking-[.18em] text-gold">Digital</div>
        </div>
      )}
    </Link>
  )
}

export function AppShell({ children, user }: {
  children: React.ReactNode
  user: { name: string; email: string; church?: string | null }
}) {
  const pathname = usePathname()
  const router = useRouter()
  const online = useOnlineStatus()
  const { theme, setTheme } = useTheme()
  // Modo apresentação (/pulpito/[id]): oculta chrome do app para o sermão
  // ocupar toda a tela — principalmente no celular.
  const isPresentation = pathname.startsWith('/pulpito/')
  const [collapsedOverride, setCollapsedOverride] = React.useState<boolean | null>(null)
  const collapsedStored = React.useSyncExternalStore(subscribeStorage, getCollapsedSnapshot, getServerFalse)
  const collapsed = collapsedOverride ?? collapsedStored
  const isIos = React.useSyncExternalStore(subscribeStorage, getIosSnapshot, getServerFalse)
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [installEvent, setInstallEvent] = React.useState<InstallPromptEvent | null>(null)
  const [iosDialog, setIosDialog] = React.useState(false)

  React.useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault()
      setInstallEvent(event as InstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const toggleSidebar = () => {
    const next = !collapsed
    setCollapsedOverride(next)
    localStorage.setItem('pulpito:sidebar-collapsed', next ? '1' : '0')
  }

  const installApp = async () => {
    if (isIos && !installEvent) { setIosDialog(true); return }
    if (!installEvent) return
    await installEvent.prompt()
    await installEvent.userChoice
    setInstallEvent(null)
  }

  const handleLogout = async () => {
    await clearOfflineData().catch(() => undefined)
    await signOut({ redirect: false })
    router.push('/login')
    router.refresh()
  }

  const handleSync = async () => {
    const report = await syncOfflineQueue()
    toast.success(`Sincronização concluída: ${report.synced} enviado(s)${report.conflicts ? `, ${report.conflicts} conflito(s)` : ''}${report.errors ? `, ${report.errors} erro(s)` : ''}.`)
  }

  const navList = (isMobile = false) => (
    <nav className={cn('flex flex-1 flex-col gap-1 overflow-y-auto px-2', collapsed && !isMobile && 'px-1.5')}>
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Link
            key={href}
            href={href}
            onClick={() => setMobileOpen(false)}
            title={collapsed && !isMobile ? label : undefined}
            className={cn(
              'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors',
              collapsed && !isMobile && 'justify-center px-0',
              active ? 'bg-sidebar-accent text-white shadow-sm' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-white',
            )}
          >
            <Icon className={cn('h-[18px] w-[18px] shrink-0', active && 'text-gold')} />
            {(!collapsed || isMobile) && <span className="truncate">{label}</span>}
            {active && (!collapsed || isMobile) && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-gold" />}
          </Link>
        )
      })}
    </nav>
  )

  const sidebarFooter = (isMobile = false) => (
    <div className="space-y-2 border-t border-sidebar-border p-2">
      {!online && (
        <div className="flex items-center gap-2 rounded-lg bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
          <CloudOff className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Modo offline · dados locais</span>}
        </div>
      )}
      <Link href="/configuracoes" className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-white', collapsed && !isMobile && 'justify-center px-0')}>
        <Settings className="h-[18px] w-[18px] shrink-0" />
        {(!collapsed || isMobile) && 'Configurações'}
      </Link>
      {!isMobile && (
        <button
          type="button"
          onClick={toggleSidebar}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[13px] text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-white"
          title={collapsed ? 'Expandir menu' : 'Recolher menu'}
        >
          {collapsed ? <ChevronsRight className="h-[18px] w-[18px]" /> : <ChevronsLeft className="h-[18px] w-[18px]" />}
          {!collapsed && 'Recolher menu'}
        </button>
      )}
    </div>
  )

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar desktop */}
      {!isPresentation && (
      <aside className={cn('sticky top-0 hidden h-screen shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:flex', collapsed ? 'w-[76px]' : 'w-[248px]')}>
        <div className={cn('flex h-16 items-center border-b border-sidebar-border px-3', collapsed && 'justify-center px-1')}>
          <Brand collapsed={collapsed} />
        </div>
        <div className={cn('px-3 pt-4', collapsed && 'px-1.5')}>
          {(!collapsed) ? (
            <Link href="/sermons/novo" className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-gold text-sm font-semibold text-[#0B1F3A] shadow-sm transition hover:bg-[#d8b53c]">
              <Sparkles className="h-4 w-4" /> Novo sermão
            </Link>
          ) : (
            <Link href="/sermons/novo" title="Novo sermão" className="flex h-10 w-full items-center justify-center rounded-lg bg-gold text-[#0B1F3A] hover:bg-[#d8b53c]">
              <Sparkles className="h-4 w-4" />
            </Link>
          )}
        </div>
        <div className="pt-3">{navList()}</div>
        {sidebarFooter()}
      </aside>
      )}

      {/* Conteúdo */}
      <div className="flex min-w-0 flex-1 flex-col">
        {!isPresentation && (
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-card/90 px-3 backdrop-blur-sm sm:px-5">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0">
              <SheetTitle className="sr-only">Menu de navegação</SheetTitle>
              <div className="flex h-16 items-center border-b border-sidebar-border px-3"><Brand collapsed={false} /></div>
              <div className="px-3 pt-4"><Link href="/sermons/novo" className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-gold text-sm font-semibold text-[#0B1F3A]"><Sparkles className="h-4 w-4" /> Novo sermão</Link></div>
              <div className="pt-3">{navList(true)}</div>
              {sidebarFooter(true)}
            </SheetContent>
          </Sheet>

          <div className="hidden items-center gap-1 text-xs text-muted-foreground md:flex">
            <span className="font-semibold text-foreground">{user.church || 'Púlpito Pro'}</span>
            <span>·</span>
            <span>{online ? 'Conectado' : 'Offline'}</span>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            {!online && (
              <Button variant="outline" size="sm" onClick={handleSync} className="h-9 border-amber-400/50 text-amber-700 dark:text-amber-300" title="Tentar sincronizar alterações">
                <CloudOff className="h-4 w-4" /><span className="hidden sm:inline">Offline</span>
              </Button>
            )}
            {online && (
              <Button variant="ghost" size="icon-sm" onClick={handleSync} title="Sincronizar agora" aria-label="Sincronizar">
                <Wifi className="h-4 w-4 text-emerald-600" />
              </Button>
            )}
            <Button variant="ghost" size="icon-sm" asChild title="Pesquisa global (Ctrl+K)">
              <Link href="/pesquisa" aria-label="Pesquisar"><Search className="h-4 w-4" /></Link>
            </Button>
            {(installEvent || isIos) && (
              <Button variant="outline" size="sm" className="h-9" onClick={installApp} title={isIos ? 'Instruções para instalar no iOS' : 'Instalar aplicativo'}>
                <Download className="h-4 w-4" /><span className="hidden sm:inline">Instalar</span>
              </Button>
            )}
            <Button variant="ghost" size="icon-sm" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Alternar tema" aria-label="Alternar tema">
              <Sun className="h-4 w-4 dark:hidden" /><Moon className="hidden h-4 w-4 dark:block" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" className="rounded-full bg-secondary" aria-label="Conta do usuário">
                  <User className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel>
                  <div className="truncate font-semibold text-foreground">{user.name}</div>
                  <div className="truncate text-xs font-normal text-muted-foreground">{user.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => router.push('/configuracoes')}><Settings /> Configurações</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => router.push('/configuracoes?aba=backup')}><BookMarked /> Backup e dados</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive onSelect={handleLogout}><LogOut /> Sair com segurança</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        )}

        <main className="min-w-0 flex-1">{children}</main>
      </div>

      <Dialog open={iosDialog} onOpenChange={setIosDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Instalar no iPhone ou iPad</DialogTitle>
            <DialogDescription>O Safari não permite instalação automática via botão. Siga estes passos:</DialogDescription>
          </DialogHeader>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>Toque no botão <strong>Compartilhar</strong> (quadrado com seta para cima) na barra do Safari.</li>
            <li>Role a lista e selecione <strong>Adicionar à Tela de Início</strong>.</li>
            <li>Confirme tocando em <strong>Adicionar</strong> no canto superior direito.</li>
            <li>Abra o ícone <strong>Púlpito Pro</strong> na tela inicial para usar em tela cheia e offline.</li>
          </ol>
          <Button className="gold" onClick={() => setIosDialog(false)}>Entendi</Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}
