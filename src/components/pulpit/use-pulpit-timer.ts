'use client'

import * as React from 'react'

export interface TimerSettings {
  mode: 'CRONOMETRO' | 'REGRESSIVO'
  defaultMinutes: number
  position: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'
  size: 'pequena' | 'media' | 'grande'
  visible: boolean
  visualAlerts: boolean
  soundEnabled: boolean
  vibrateEnabled: boolean
  yellowAtMinutes: number
  orangeAtMinutes: number
}

export type TimerPhase = 'normal' | 'yellow' | 'orange' | 'expired'

function beep() {
  try {
    const Ctor: typeof AudioContext | undefined = window.AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    const ctx = new Ctor()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.36)
    setTimeout(() => { void ctx.close() }, 600)
  } catch {
    /* áudio bloqueado pelo navegador */
  }
}

export function usePulpitTimer(settings: TimerSettings, onSessionToggle?: (running: boolean, elapsedSeconds: number) => void) {
  const [mode, setMode] = React.useState<TimerSettings['mode']>(settings.mode)
  const [running, setRunning] = React.useState(false)
  const [elapsed, setElapsed] = React.useState(0)
  const [phase, setPhase] = React.useState<TimerPhase>('normal')
  const lastPhase = React.useRef<TimerPhase>('normal')
  const startedAt = React.useRef<number | null>(null)
  const accumulated = React.useRef(0)

  const targetSeconds = settings.defaultMinutes * 60

  React.useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      const total = accumulated.current + (Date.now() - (startedAt.current ?? Date.now())) / 1000
      const whole = Math.floor(total)
      setElapsed(whole)
      if (mode === 'CRONOMETRO') {
        const remaining = targetSeconds - whole
        const next: TimerPhase = remaining <= 0 ? 'expired'
          : remaining <= settings.orangeAtMinutes * 60 ? 'orange'
            : remaining <= settings.yellowAtMinutes * 60 ? 'yellow' : 'normal'
        if (next !== lastPhase.current) {
          lastPhase.current = next
          setPhase(next)
          if (settings.visualAlerts && next !== 'normal') {
            if (settings.soundEnabled) beep()
            if (settings.vibrateEnabled && 'vibrate' in navigator) navigator.vibrate(next === 'expired' ? [200, 100, 200] : 120)
          }
        }
      } else {
        const remaining = Math.max(0, targetSeconds - whole)
        const next: TimerPhase = remaining <= 0 ? 'expired'
          : remaining <= settings.orangeAtMinutes * 60 ? 'orange'
            : remaining <= settings.yellowAtMinutes * 60 ? 'yellow' : 'normal'
        if (next !== lastPhase.current) {
          lastPhase.current = next
          setPhase(next)
          if (settings.visualAlerts && next !== 'normal') {
            if (settings.soundEnabled) beep()
            if (settings.vibrateEnabled && 'vibrate' in navigator) navigator.vibrate(next === 'expired' ? [200, 100, 200] : 120)
          }
        }
        if (remaining <= 0) {
          setRunning(false)
          accumulated.current = targetSeconds
          startedAt.current = null
        }
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [running, mode, targetSeconds, settings.orangeAtMinutes, settings.yellowAtMinutes, settings.visualAlerts, settings.soundEnabled, settings.vibrateEnabled])

  const start = React.useCallback(() => {
    if (mode === 'REGRESSIVO' && accumulated.current >= targetSeconds) {
      accumulated.current = 0
      setElapsed(0)
      setPhase('normal')
      lastPhase.current = 'normal'
    }
    startedAt.current = Date.now()
    setRunning(true)
    onSessionToggle?.(true, Math.floor(accumulated.current))
  }, [mode, targetSeconds, onSessionToggle])

  const pause = React.useCallback(() => {
    if (startedAt.current) accumulated.current += (Date.now() - startedAt.current) / 1000
    startedAt.current = null
    setRunning(false)
    onSessionToggle?.(false, Math.floor(accumulated.current))
  }, [onSessionToggle])

  const toggle = React.useCallback(() => {
    if (running) pause()
    else start()
  }, [running, pause, start])

  const reset = React.useCallback(() => {
    setRunning(false)
    setElapsed(0)
    setPhase('normal')
    lastPhase.current = 'normal'
    accumulated.current = 0
    startedAt.current = null
    onSessionToggle?.(false, 0)
  }, [onSessionToggle])

  const changeMode = React.useCallback((next: TimerSettings['mode']) => {
    setMode(next)
    reset()
  }, [reset])

  const displayedSeconds = mode === 'REGRESSIVO' ? Math.max(0, targetSeconds - elapsed) : elapsed
  const progress = Math.min(100, Math.round((elapsed / Math.max(1, targetSeconds)) * 100))

  return { mode, running, elapsed, displayedSeconds, phase, progress, start, pause, toggle, reset, changeMode }
}

export function formatTimer(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}
