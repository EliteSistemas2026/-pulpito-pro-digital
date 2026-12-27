'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  ArrowLeft, BookOpen, ChevronDown, ChevronUp,
  Clock, CloudOff, Download, Edit3, List, Loader2, Maximize2,
  Minimize2, Minus, MonitorPlay, Pause, Play, Plus, RotateCcw,
  SlidersHorizontal, StopCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { apiGet, apiPatch, apiPost, ApiClientError } from '@/lib/client/api'
import { cn, formatDateTime } from '@/lib/utils'
import { extractTopics, jsonToHtml, type TipTapNode } from '@/lib/documents/tiptap-utils'
import { getCachedSermon, cacheSermon } from '@/lib/offline/db'
import { prepareForMinistry } from '@/lib/offline/sync'
import { useOnlineStatus } from '@/hooks/use-online-status'
import { mergePreferences, type Preferences } from '@/lib/preferences'
import { usePulpitTimer, formatTimer, type TimerSettings } from '@/components/pulpit/use-pulpit-timer'
import { useTeleprompter } from '@/components/pulpit/use-teleprompter'
import type { SermonRecord, UserSettingsRecord } from '@/lib/types'

export default function PulpitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params)
  const router = useRouter()
  const online = useOnlineStatus()

  const [sermon, setSermon] = React.useState<SermonRecord | null>(null)
  const [prefs, setPrefs] = React.useState<Preferences>(mergePreferences(undefined))
  const [church, setChurch] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [isFullscreen, setIsFullscreen] = React.useState(false)
  const [controlsVisible, setControlsVisible] = React.useState(true)
  const [indexOpen, setIndexOpen] = React.useState(false)
  const [settingsOpen, setSettingsOpen] = React.useState(false)
  const [finishOpen, setFinishOpen] = React.useState(false)
  const [sessionId, setSessionId] = React.useState<string | null>(null)
  const [preparing, setPreparing] = React.useState(false)
  const [progress, setProgress] = React.useState(0)
  const [activeSection, setActiveSection] = React.useState(0)
  const [sectionIds, setSectionIds] = React.useState<string[]>([])
  const [savingPrefs, setSavingPrefs] = React.useState(false)

  const scrollRef = React.useRef<HTMLDivElement | null>(null)
  const contentRef = React.useRef<HTMLDivElement | null>(null)
  const touchStart = React.useRef<{ x: number; y: number } | null>(null)
  const lastProgressPost = React.useRef(0)
  const sessionIdRef = React.useRef<string | null>(null)
  const savingRef = React.useRef(false)

  const onSessionToggle = React.useCallback((running: boolean, elapsedSeconds: number) => {
    if (!online) return
    if (running && !sessionIdRef.current) {
      apiPost<{ session: { id: string } }>('/api/sessions', {
        sermonId: id, mode: 'PULPITO', targetSeconds: prefs.timer.defaultMinutes * 60,
      }).then((r) => {
        sessionIdRef.current = r.session.id
        setSessionId(r.session.id)
      }).catch(() => undefined)
    } else if (!running && elapsedSeconds > 0 && sessionIdRef.current) {
      const sid = sessionIdRef.current
      sessionIdRef.current = null
      setSessionId(null)
      apiPost('/api/sessions', { action: 'finalizar', sessionId: sid, elapsedSeconds, savedToHistory: false }).catch(() => undefined)
    }
  }, [id, online, prefs.timer.defaultMinutes])

  const timer = usePulpitTimer(prefs.timer, onSessionToggle)
  const teleprompter = useTeleprompter(scrollRef, prefs.teleprompter.speed)

  const applyPrefs = React.useCallback((next: Preferences, save = true) => {
    setPrefs(next)
    localStorage.setItem('pulpito:pulpit-prefs', JSON.stringify(next))
    if (save && online && !savingRef.current) {
      savingRef.current = true
      setSavingPrefs(true)
      apiPatch('/api/settings', { preferences: next }).catch(() => undefined).finally(() => {
        savingRef.current = false
        setSavingPrefs(false)
      })
    }
  }, [online])

  const load = React.useCallback(async () => {
    try {
      const [sermonRes, settingsRes] = await Promise.all([
        apiGet<{ sermon: SermonRecord; tags: unknown[] }>(`/api/sermons/${id}`),
        apiGet<{ settings: UserSettingsRecord; user: { church?: string | null } | null }>('/api/settings'),
      ])
      setSermon(sermonRes.sermon)
      await cacheSermon(sermonRes.sermon).catch(() => undefined)
      const stored = localStorage.getItem('pulpito:pulpit-prefs')
      const merged = stored
        ? mergePreferences(JSON.parse(stored) as Record<string, unknown>)
        : mergePreferences(settingsRes.settings.preferences)
      setPrefs(merged)
      setChurch(settingsRes.user?.church ?? null)
      localStorage.setItem('pulpito:pulpit-prefs', JSON.stringify(merged))
      if (stored) apiPatch('/api/settings', { preferences: merged }).catch(() => undefined)
    } catch (error) {
      const cached = await getCachedSermon(id).catch(() => undefined)
      if (cached) {
        setSermon(cached)
        const stored = localStorage.getItem('pulpito:pulpit-prefs')
        if (stored) setPrefs(mergePreferences(JSON.parse(stored) as Record<string, unknown>))
        toast.info('Exibindo sermão armazenado no dispositivo (offline).')
      } else {
        setError(error instanceof ApiClientError ? error.message : 'Não foi possível carregar o sermão para apresentação.')
      }
    } finally {
      setLoading(false)
    }
  }, [id])

  React.useEffect(() => {
    void (async () => { await load() })()
  }, [load])

  // Atribui âncoras às seções renderizadas para navegação pelo índice.
  React.useEffect(() => {
    if (!contentRef.current) return
    const nodes = Array.from(contentRef.current.querySelectorAll<HTMLElement>('section.sermon-block, h1[data-topic], h2[data-topic], h3[data-topic]'))
    const ids: string[] = []
    nodes.forEach((node, i) => {
      const anchor = `pulpito-sec-${i}`
      node.id = anchor
      ids.push(anchor)
    })
    setSectionIds(ids)
  }, [sermon?.id, sermon?.content])

  // Wake Lock para manter a tela acesa durante a ministração.
  React.useEffect(() => {
    if (!prefs.pulpit.wakeLock || !('wakeLock' in navigator)) return
    let sentinel: { release: () => Promise<void> } | null = null
    let cancelled = false
    const acquire = async () => {
      try {
        if (document.visibilityState === 'visible') {
          sentinel = await (navigator as Navigator & { wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock.request('screen')
        }
      } catch { /* wake lock não suportado ou negado */ }
    }
    void acquire()
    const onVisible = () => { if (document.visibilityState === 'visible' && !cancelled) void acquire() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void sentinel?.release().catch(() => undefined)
    }
  }, [prefs.pulpit.wakeLock])

  React.useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const topics = React.useMemo(() => extractTopics(sermon?.content), [sermon?.content])
  const html = React.useMemo(() => jsonToHtml(sermon?.content as unknown as TipTapNode), [sermon?.content])

  const scrollBy = React.useCallback((delta: number) => {
    const el = scrollRef.current
    if (!el) return
    teleprompter.setActive(false)
    el.scrollBy({ top: delta, behavior: 'smooth' })
  }, [teleprompter])

  const goToSection = React.useCallback((index: number) => {
    const target = sectionIds[Math.max(0, Math.min(sectionIds.length - 1, index))]
    if (target) {
      teleprompter.setActive(false)
      document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setActiveSection(index)
      setIndexOpen(false)
    }
  }, [sectionIds, teleprompter])

  const toggleFullscreen = React.useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      toast.info('Seu navegador não permitiu ativar a tela cheia.')
    }
  }, [])

  const changeFontSize = React.useCallback((delta: number) => {
    const next = Math.max(16, Math.min(56, prefs.pulpit.fontSize + delta))
    applyPrefs({ ...prefs, pulpit: { ...prefs.pulpit, fontSize: next } })
  }, [prefs, applyPrefs])

  const finishSession = React.useCallback(async (saveHistory: boolean) => {
    timer.reset()
    teleprompter.stop()
    setFinishOpen(false)
    if (saveHistory && sermon) {
      try {
        await apiPost('/api/history', {
          sermonId: sermon.id,
          title: sermon.title,
          ministeredAt: new Date().toISOString(),
          church: church ?? null,
          actualMinutes: Math.max(1, Math.round(timer.elapsed / 60)),
        })
        toast.success('Ministração registrada no histórico.')
      } catch (error) {
        toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível registrar no histórico.')
      }
    }
  }, [timer, teleprompter, sermon, church])

  // Atalhos de teclado e controles de apresentação remota (Bluetooth).
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const key = event.key
      if (key === 'ArrowDown' || key === 'PageDown' || key === ' ') {
        event.preventDefault()
        scrollBy(window.innerHeight * 0.65)
      } else if (key === 'ArrowUp' || key === 'PageUp') {
        event.preventDefault()
        scrollBy(-window.innerHeight * 0.65)
      } else if (key === 'ArrowRight') {
        event.preventDefault()
        goToSection(activeSection + 1)
      } else if (key === 'ArrowLeft') {
        event.preventDefault()
        goToSection(activeSection - 1)
      } else if (key === 'Home') {
        event.preventDefault()
        scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
      } else if (key === 'End') {
        event.preventDefault()
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
      } else if (key === '+' || key === '=') {
        changeFontSize(2)
      } else if (key === '-') {
        changeFontSize(-2)
      } else if (key.toLowerCase() === 't') {
        timer.toggle()
      } else if (key.toLowerCase() === 'r') {
        timer.reset()
      } else if (key.toLowerCase() === 'p') {
        teleprompter.toggle()
      } else if (key.toLowerCase() === 'f') {
        void toggleFullscreen()
      } else if (key.toLowerCase() === 'i') {
        setIndexOpen((v) => !v)
      } else if (key.toLowerCase() === 's') {
        setSettingsOpen((v) => !v)
      } else if (key.toLowerCase() === 'h') {
        setControlsVisible((v) => !v)
      } else if (key === 'Escape') {
        if (settingsOpen || indexOpen || finishOpen) {
          setSettingsOpen(false); setIndexOpen(false); setFinishOpen(false)
        } else router.push('/pulpito')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [scrollBy, goToSection, activeSection, changeFontSize, timer, teleprompter, toggleFullscreen, settingsOpen, indexOpen, finishOpen, router])

  const onScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const max = el.scrollHeight - el.clientHeight
    const pct = max > 0 ? Math.min(100, Math.round((el.scrollTop / max) * 100)) : 100
    setProgress(pct)
    if (sectionIds.length) {
      let current = 0
      for (let i = 0; i < sectionIds.length; i++) {
        const node = document.getElementById(sectionIds[i])
        if (node && node.getBoundingClientRect().top <= 160) current = i
      }
      setActiveSection(current)
    }
    if (sermon && Date.now() - lastProgressPost.current > 10000) {
      lastProgressPost.current = Date.now()
      apiPost('/api/reading-progress', { targetType: 'SERMON', targetId: sermon.id, progressPercent: pct, scrollTop: el.scrollTop }).catch(() => undefined)
    }
  }

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]
    if (t) touchStart.current = { x: t.clientX, y: t.clientY }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current
    const t = e.changedTouches[0]
    touchStart.current = null
    if (!start || !t) return
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    // A rolagem vertical é nativa: acompanha o dedo exatamente (1:1),
    // sem pulos artificiais. Aqui só tratamos o gesto horizontal
    // para navegar entre seções.
    if (Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy)) goToSection(activeSection + (dx < 0 ? 1 : -1))
  }

  const prepareOffline = async () => {
    if (!sermon) return
    setPreparing(true)
    try {
      await cacheSermon(sermon)
      const count = await prepareForMinistry([sermon.id])
      toast.success(`Pronto para ministrar offline (${count} recurso(s) em cache).`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao preparar modo offline.')
    } finally {
      setPreparing(false)
    }
  }

  if (loading) return <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-[#0B1F3A] p-8"><Skeleton className="h-10 w-72 bg-white/10" /><Skeleton className="h-[60vh] w-full max-w-3xl bg-white/10" /></div>
  if (error || !sermon) return (
    <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-background p-8 text-center">
      <MonitorPlay className="h-12 w-12 text-muted-foreground" />
      <h1 className="text-xl font-semibold">{error ?? 'Sermão não encontrado'}</h1>
      <Button asChild><Link href="/pulpito">Voltar ao modo púlpito</Link></Button>
    </div>
  )

  const pTheme = prefs.pulpit.theme
  const themeClass = pTheme === 'claro' ? 'pulpit-light' : pTheme === 'sepia' ? 'pulpit-sepia' : 'pulpit-dark'
  const timerPositionClass = {
    'bottom-right': 'bottom-5 right-5',
    'bottom-left': 'bottom-5 left-5',
    'top-right': 'top-1.5 right-14',
    'top-left': 'top-1.5 left-3',
  }[prefs.timer.position]
  const timerSizeClass = { pequena: 'text-sm px-2.5 py-1', media: 'text-lg px-3 py-1.5', grande: 'text-3xl px-4 py-2' }[prefs.timer.size]
  const timerAtTop = prefs.timer.position.startsWith('top')
  const timerPhaseClass = timer.phase === 'expired'
    ? 'border-red-500 bg-red-600/80 text-white animate-pulse'
    : timer.phase === 'orange'
      ? 'border-orange-400 bg-orange-600/70 text-white'
      : timer.phase === 'yellow'
        ? 'border-amber-400 bg-amber-500/70 text-white'
        : 'border-white/10 bg-black/40 text-white/90'

  return (
    <div className={cn('relative flex h-dvh flex-col overflow-hidden', themeClass)}>
      {/* Barra superior de controles */}
      <header className={cn('relative z-30 flex flex-wrap items-center gap-2 border-b border-white/10 bg-black/25 px-3 py-2 backdrop-blur-md transition-opacity duration-300 sm:px-5', !controlsVisible && 'pointer-events-none opacity-0')}>
        <Button variant="ghost" size="icon-sm" onClick={() => router.push('/pulpito')} title="Sair (Esc)" aria-label="Sair do modo púlpito">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold sm:text-base">{sermon.title}</h1>
          <p className="truncate text-xs opacity-70">{sermon.mainVerse || sermon.subtitle || 'Modo Púlpito'}</p>
        </div>
        {prefs.timer.visible && timerAtTop && (
          <span className={cn('flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-sm font-semibold tabular-nums backdrop-blur-md', timerPhaseClass)}
            title="Timer (T inicia/pausa · R zera)" aria-label={`Timer: ${formatTimer(timer.displayedSeconds)}`}>
            <Clock className="h-3.5 w-3.5 shrink-0" />
            {formatTimer(timer.displayedSeconds)}
            {prefs.timer.visualAlerts && timer.phase === 'expired' && <span className="text-[10px] font-bold uppercase">Tempo!</span>}
          </span>
        )}
        {!online && <Badge variant="gold" className="gap-1"><CloudOff className="h-3 w-3" /> Offline</Badge>}
        {savingPrefs && <span className="hidden items-center gap-1 text-[11px] opacity-70 sm:inline-flex"><Loader2 className="h-3 w-3 animate-spin" /> Salvando ajustes</span>}
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setIndexOpen(true)} title="Índice (I)"><List className="h-4 w-4" /><span className="hidden sm:inline">Índice</span></Button>
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setSettingsOpen(true)} title="Ajustes (S)"><SlidersHorizontal className="h-4 w-4" /><span className="hidden sm:inline">Ajustes</span></Button>
          <Button variant="ghost" size="icon-sm" className="hidden sm:inline-flex" onClick={() => changeFontSize(-2)} title="Diminuir fonte (-)" aria-label="Diminuir fonte"><Minus className="h-4 w-4" /></Button>
          <span className="hidden w-9 items-center justify-center text-center text-xs sm:inline-flex" title="Tamanho da fonte">{prefs.pulpit.fontSize}</span>
          <Button variant="ghost" size="icon-sm" className="hidden sm:inline-flex" onClick={() => changeFontSize(2)} title="Aumentar fonte (+)" aria-label="Aumentar fonte"><Plus className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon-sm" onClick={toggleFullscreen} title={isFullscreen ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'} aria-label="Tela cheia">
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => setControlsVisible(false)} title="Ocultar barra (H)" aria-label="Ocultar barra"><ChevronUp className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon-sm" className="hidden sm:inline-flex" asChild title="Editar sermão"><Link href={`/sermon/${sermon.id}`}><Edit3 className="h-4 w-4" /></Link></Button>
        </div>
      </header>

      {!controlsVisible && (
        <button type="button" onClick={() => setControlsVisible(true)}
          className="absolute right-3 top-3 z-30 rounded-full bg-black/40 p-2 text-white/70 backdrop-blur hover:text-white" title="Mostrar controles (H)" aria-label="Mostrar controles">
          <ChevronDown className="h-4 w-4" />
        </button>
      )}

      {/* Conteúdo da mensagem */}
      <div ref={scrollRef} onScroll={onScroll} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
        className="min-h-0 flex-1 touch-pan-y overflow-y-auto scroll-smooth">
        <article
          ref={contentRef}
          className="sermon-prose mx-auto px-4 pb-28 pt-4 sm:px-8"
          style={{
            maxWidth: prefs.pulpit.maxWidth,
            fontSize: `${prefs.pulpit.fontSize}px`,
            lineHeight: prefs.pulpit.lineHeight,
            paddingLeft: prefs.pulpit.margins,
            paddingRight: prefs.pulpit.margins,
          }}
          dangerouslySetInnerHTML={{ __html: html || '<p>A mensagem ainda não possui conteúdo. Volte ao editor para escrevê-la.</p>' }}
        />
      </div>

      {/* Barra de progresso */}
      {prefs.pulpit.showProgress && (
        <div className="absolute bottom-0 left-0 right-0 z-20 h-1 bg-white/10">
          <div className="h-full bg-gold transition-[width] duration-150" style={{ width: `${progress}%` }} />
        </div>
      )}

      {/* Navegação lateral rápida */}
      {controlsVisible && (
        <div className="absolute bottom-5 left-5 z-20 hidden flex-col gap-1.5 md:flex">
          <Button variant="ghost" size="icon" className="rounded-full bg-black/30 backdrop-blur" onClick={() => scrollBy(-window.innerHeight * 0.6)} title="Rolar para cima (↑)"><ChevronUp className="h-5 w-5" /></Button>
          <Button variant="ghost" size="icon" className="rounded-full bg-black/30 backdrop-blur" onClick={() => scrollBy(window.innerHeight * 0.6)} title="Rolar para baixo (↓)"><ChevronDown className="h-5 w-5" /></Button>
        </div>
      )}

      {/* Painel flutuante de ações Ministeriais (Timer + Teleprompter + Encerrar) */}
      {controlsVisible && (
        <div className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-black/50 p-1.5 text-white shadow-2xl backdrop-blur-md">
          <Button variant="ghost" size="sm" className="h-9 rounded-full text-xs text-white hover:bg-white/15" onClick={timer.toggle} title="Iniciar/pausar timer (T)">
            {timer.running ? <Pause className="h-4 w-4 text-gold" /> : <Play className="h-4 w-4 text-gold" />}
            <span className="hidden sm:inline">{timer.running ? 'Pausar' : 'Timer'}</span>
          </Button>
          <Button variant="ghost" size="sm" className="h-9 rounded-full text-xs text-white hover:bg-white/15" onClick={timer.reset} title="Zerar timer (R)"><RotateCcw className="h-3.5 w-3.5" /></Button>
          <span className="h-5 w-px bg-white/20" />
          <Button variant={teleprompter.active ? 'gold' : 'ghost'} size="sm" className={cn('h-9 rounded-full text-xs', !teleprompter.active && 'text-white hover:bg-white/15')} onClick={teleprompter.toggle} title="Teleprompter (P)">
            {teleprompter.active && !teleprompter.paused ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span className="hidden sm:inline">Teleprompter</span>
          </Button>
          {teleprompter.active && <Button variant="ghost" size="icon-sm" className="rounded-full text-white hover:bg-white/15" onClick={teleprompter.reverse} title="Inverter direção"><RotateCcw className="h-3.5 w-3.5" /></Button>}
          <span className="h-5 w-px bg-white/20" />
          <Button variant="ghost" size="sm" className="h-9 rounded-full text-xs text-white hover:bg-white/15" onClick={prepareOffline} disabled={preparing} title="Preparar para uso offline">
            {preparing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            <span className="hidden lg:inline">Offline</span>
          </Button>
          <Button variant="ghost" size="sm" className="h-9 rounded-full text-xs text-amber-300 hover:bg-white/15" onClick={() => { timer.pause(); setFinishOpen(true) }} title="Encerrar ministração">
            <StopCircle className="h-4 w-4" /><span className="hidden sm:inline">Encerrar</span>
          </Button>
        </div>
      )}

      {/* Timer flutuante (posições inferiores, ou no topo quando a barra está oculta) */}
      {prefs.timer.visible && (!timerAtTop || !controlsVisible) && (
        <div className={cn('pointer-events-auto absolute z-40 select-none rounded-full border font-mono font-semibold tabular-nums backdrop-blur-md', timerPositionClass, timerSizeClass, timerPhaseClass)}>
          <div className="flex items-center gap-2">
            <Clock className={cn('shrink-0', prefs.timer.size === 'grande' ? 'h-6 w-6' : 'h-3.5 w-3.5')} />
            <span>{formatTimer(timer.displayedSeconds)}</span>
          </div>
          {prefs.timer.visualAlerts && timer.phase !== 'normal' && (
            <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider">
              {timer.phase === 'expired' ? 'Tempo encerrado' : timer.phase === 'orange' ? 'Faltam poucos minutos' : 'Atenção ao tempo'}
            </p>
          )}
          {prefs.timer.size === 'grande' && <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/25"><div className="h-full bg-gold" style={{ width: `${timer.progress}%` }} /></div>}
        </div>
      )}

      {/* Índice de seções */}
      <Dialog open={indexOpen} onOpenChange={setIndexOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Índice da mensagem</DialogTitle><DialogDescription>{topics.length} seção(ões) · navegue com as setas ← →</DialogDescription></DialogHeader>
          <div className="max-h-[60vh] space-y-1 overflow-y-auto">
            {topics.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Adicione blocos ministeriais ou títulos no editor para montar o índice.</p>}
            {topics.map((topic, i) => (
              <button key={topic.id} type="button" onClick={() => goToSection(i)}
                className={cn('flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                  activeSection === i ? 'bg-accent font-semibold text-accent-foreground' : 'hover:bg-muted')}>
                <span className="text-xs text-gold">{String(i + 1).padStart(2, '0')}</span>
                <span className="flex-1 truncate">{topic.title}</span>
                {topic.kind === 'BLOCK' && <Badge variant="outline" className="text-[10px]">Bloco</Badge>}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Ajustes visuais, timer e teleprompter */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>Ajustes do Modo Púlpito</DialogTitle><DialogDescription>As preferências são salvas na sua conta e aplicadas nas próximas ministrações.</DialogDescription></DialogHeader>
          <div className="grid gap-6 sm:grid-cols-2">
            <section className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold"><BookOpen className="h-4 w-4 text-gold" /> Aparência</h3>
              <div className="space-y-1.5"><Label>Tema do púlpito</Label>
                <Select value={prefs.pulpit.theme} onValueChange={(v) => applyPrefs({ ...prefs, pulpit: { ...prefs.pulpit, theme: v } })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="escuro">Escuro (púlpito)</SelectItem><SelectItem value="claro">Claro</SelectItem><SelectItem value="sepia">Sépia</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label htmlFor="p-size">Tamanho da fonte: {prefs.pulpit.fontSize}px</Label><Input id="p-size" type="range" min={16} max={56} value={prefs.pulpit.fontSize} onChange={(e) => applyPrefs({ ...prefs, pulpit: { ...prefs.pulpit, fontSize: Number(e.target.value) } })} /></div>
              <div className="space-y-1.5"><Label htmlFor="p-line">Entrelinha: {prefs.pulpit.lineHeight.toFixed(1)}</Label><Input id="p-line" type="range" min={1.2} max={2.4} step={0.1} value={prefs.pulpit.lineHeight} onChange={(e) => applyPrefs({ ...prefs, pulpit: { ...prefs.pulpit, lineHeight: Number(e.target.value) } })} /></div>
              <div className="space-y-1.5"><Label htmlFor="p-width">Largura do texto: {prefs.pulpit.maxWidth}px</Label><Input id="p-width" type="range" min={560} max={1200} step={20} value={prefs.pulpit.maxWidth} onChange={(e) => applyPrefs({ ...prefs, pulpit: { ...prefs.pulpit, maxWidth: Number(e.target.value) } })} /></div>
              <div className="space-y-1.5"><Label htmlFor="p-margin">Margens: {prefs.pulpit.margins}px</Label><Input id="p-margin" type="range" min={0} max={80} step={4} value={prefs.pulpit.margins} onChange={(e) => applyPrefs({ ...prefs, pulpit: { ...prefs.pulpit, margins: Number(e.target.value) } })} /></div>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={prefs.pulpit.showProgress} onCheckedChange={(v) => applyPrefs({ ...prefs, pulpit: { ...prefs.pulpit, showProgress: v === true } })} /> Mostrar barra de progresso</label>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={prefs.pulpit.wakeLock} onCheckedChange={(v) => applyPrefs({ ...prefs, pulpit: { ...prefs.pulpit, wakeLock: v === true } })} /> Manter tela acesa (Wake Lock)</label>
            </section>

            <section className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold"><Clock className="h-4 w-4 text-gold" /> Timer</h3>
              <div className="space-y-1.5"><Label>Modo</Label>
                <Select value={prefs.timer.mode} onValueChange={(v) => { const mode = v as TimerSettings['mode']; timer.changeMode(mode); applyPrefs({ ...prefs, timer: { ...prefs.timer, mode } }) }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="CRONOMETRO">Cronômetro (crescente)</SelectItem><SelectItem value="REGRESSIVO">Contagem regressiva</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label htmlFor="t-min">Duração planejada: {prefs.timer.defaultMinutes} min</Label><Input id="t-min" type="range" min={5} max={180} value={prefs.timer.defaultMinutes} onChange={(e) => applyPrefs({ ...prefs, timer: { ...prefs.timer, defaultMinutes: Number(e.target.value) } })} /></div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5"><Label>Posição</Label>
                  <Select value={prefs.timer.position} onValueChange={(v) => applyPrefs({ ...prefs, timer: { ...prefs.timer, position: v as TimerSettings['position'] } })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="top-right">Topo (discreto)</SelectItem><SelectItem value="top-left">Topo esquerda</SelectItem><SelectItem value="bottom-right">Inferior direita</SelectItem><SelectItem value="bottom-left">Inferior esquerda</SelectItem></SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5"><Label>Tamanho</Label>
                  <Select value={prefs.timer.size} onValueChange={(v) => applyPrefs({ ...prefs, timer: { ...prefs.timer, size: v as TimerSettings['size'] } })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="pequena">Pequeno</SelectItem><SelectItem value="media">Médio</SelectItem><SelectItem value="grande">Grande</SelectItem></SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5"><Label htmlFor="t-yellow">Alerta amarelo (min)</Label><Input id="t-yellow" type="number" min={1} max={60} value={prefs.timer.yellowAtMinutes} onChange={(e) => applyPrefs({ ...prefs, timer: { ...prefs.timer, yellowAtMinutes: Number(e.target.value) } })} /></div>
                <div className="space-y-1.5"><Label htmlFor="t-orange">Alerta laranja (min)</Label><Input id="t-orange" type="number" min={1} max={60} value={prefs.timer.orangeAtMinutes} onChange={(e) => applyPrefs({ ...prefs, timer: { ...prefs.timer, orangeAtMinutes: Number(e.target.value) } })} /></div>
              </div>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={prefs.timer.visible} onCheckedChange={(v) => applyPrefs({ ...prefs, timer: { ...prefs.timer, visible: v === true } })} /> Exibir timer</label>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={prefs.timer.visualAlerts} onCheckedChange={(v) => applyPrefs({ ...prefs, timer: { ...prefs.timer, visualAlerts: v === true } })} /> Alertas visuais</label>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={prefs.timer.soundEnabled} onCheckedChange={(v) => applyPrefs({ ...prefs, timer: { ...prefs.timer, soundEnabled: v === true } })} /> Alerta sonoro</label>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={prefs.timer.vibrateEnabled} onCheckedChange={(v) => applyPrefs({ ...prefs, timer: { ...prefs.timer, vibrateEnabled: v === true } })} /> Vibrar em alertas</label>
              <div className="space-y-1.5 border-t border-border pt-3"><Label htmlFor="tp-speed">Velocidade do teleprompter: {prefs.teleprompter.speed} px/s</Label><Input id="tp-speed" type="range" min={10} max={120} value={prefs.teleprompter.speed} onChange={(e) => applyPrefs({ ...prefs, teleprompter: { ...prefs.teleprompter, speed: Number(e.target.value) } })} /></div>
            </section>
          </div>
          <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            <strong>Atalhos:</strong> ↑/↓ ou Espaço rolar · ←/→ seções · T timer · R zerar · P teleprompter · F tela cheia · I índice · S ajustes · +/− fonte · H ocultar barra · Esc sair. Controles de apresentação Bluetooth enviam teclas de seta ou PageUp/PageDown.
          </div>
        </DialogContent>
      </Dialog>

      {/* Encerrar ministração */}
      <Dialog open={finishOpen} onOpenChange={setFinishOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Encerrar ministração</DialogTitle><DialogDescription>
            Tempo decorrido: {formatTimer(timer.elapsed)} · {sermon.title}. {sessionId ? 'A sessão foi registrada.' : 'Sem sessão ativa (offline).'}
          </DialogDescription></DialogHeader>
          <div className="flex flex-col gap-2">
            <Button className="gold" onClick={() => finishSession(true)}><BookOpen className="h-4 w-4" /> Registrar no histórico e sair</Button>
            <Button variant="outline" onClick={() => finishSession(false)}>Encerrar sem registrar</Button>
            <Button variant="ghost" onClick={() => setFinishOpen(false)}>Continuar ministrando</Button>
          </div>
          <p className="text-[11px] text-muted-foreground">Registro: {formatDateTime(new Date())}</p>
        </DialogContent>
      </Dialog>
    </div>
  )
}
