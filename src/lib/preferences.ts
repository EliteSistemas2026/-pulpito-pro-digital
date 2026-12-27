import type { TimerSettings } from '@/components/pulpit/use-pulpit-timer'

export const DEFAULT_PREFERENCES = {
  pulpit: {
    theme: 'escuro',
    fontSize: 26,
    lineHeight: 1.7,
    maxWidth: 1100,
    margins: 32,
    showProgress: true,
    wakeLock: true,
  },
  timer: {
    mode: 'CRONOMETRO' as TimerSettings['mode'],
    defaultMinutes: 40,
    position: 'top-right' as TimerSettings['position'],
    size: 'pequena' as TimerSettings['size'],
    visible: true,
    visualAlerts: true,
    soundEnabled: false,
    vibrateEnabled: false,
    yellowAtMinutes: 10,
    orangeAtMinutes: 5,
  },
  teleprompter: {
    speed: 35,
    autoScroll: false,
  },
  offline: {
    autoSync: true,
    keepOfflineDays: 30,
  },
  export: {
    paperSize: 'A4',
    marginMm: 20,
    header: '',
    footer: '',
    pageNumbers: true,
  },
  library: {
    view: 'lista',
    sortBy: 'updatedAt',
  },
}

export type Preferences = typeof DEFAULT_PREFERENCES

const TIMER_TOP_MIGRATION = 'pulpito:timer-top-migrated-v2'

/**
 * Migração única: utilizadores com preferências antigas recebem o timer no topo
 * (discreto) e largura máxima maior para o sermão ocupar mais da tela.
 */
function migratePreferences(prefs: Preferences): Preferences {
  if (typeof window === 'undefined') return prefs
  try {
    if (window.localStorage.getItem(TIMER_TOP_MIGRATION)) return prefs
    window.localStorage.setItem(TIMER_TOP_MIGRATION, '1')
  } catch {
    return prefs
  }
  const next = { ...prefs }
  if (next.timer.position === 'bottom-right') next.timer.position = 'top-right'
  if (next.timer.size === 'media') next.timer.size = 'pequena'
  if (next.pulpit.maxWidth === 820) next.pulpit.maxWidth = 1100
  return next
}

export function mergePreferences(raw: Record<string, unknown> | undefined): Preferences {
  const p = (raw ?? {}) as Record<string, Record<string, unknown>>
  const merged: Preferences = {
    pulpit: { ...DEFAULT_PREFERENCES.pulpit, ...(p.pulpit ?? {}) },
    timer: { ...DEFAULT_PREFERENCES.timer, ...(p.timer ?? {}) },
    teleprompter: { ...DEFAULT_PREFERENCES.teleprompter, ...(p.teleprompter ?? {}) },
    offline: { ...DEFAULT_PREFERENCES.offline, ...(p.offline ?? {}) },
    export: { ...DEFAULT_PREFERENCES.export, ...(p.export ?? {}) },
    library: { ...DEFAULT_PREFERENCES.library, ...(p.library ?? {}) },
  }
  // Migra apenas quando há dados armazenados; a chamada inicial com undefined
  // já recebe os defaults novos e não deve consumir o marcador.
  return raw ? migratePreferences(merged) : merged
}
