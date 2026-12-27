import type { TimerSettings } from '@/components/pulpit/use-pulpit-timer'

export const DEFAULT_PREFERENCES = {
  pulpit: {
    theme: 'escuro',
    fontSize: 26,
    lineHeight: 1.7,
    maxWidth: 820,
    margins: 32,
    showProgress: true,
    wakeLock: true,
  },
  timer: {
    mode: 'CRONOMETRO' as TimerSettings['mode'],
    defaultMinutes: 40,
    position: 'bottom-right' as TimerSettings['position'],
    size: 'media' as TimerSettings['size'],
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

export function mergePreferences(raw: Record<string, unknown> | undefined): Preferences {
  const p = (raw ?? {}) as Record<string, Record<string, unknown>>
  return {
    pulpit: { ...DEFAULT_PREFERENCES.pulpit, ...(p.pulpit ?? {}) },
    timer: { ...DEFAULT_PREFERENCES.timer, ...(p.timer ?? {}) },
    teleprompter: { ...DEFAULT_PREFERENCES.teleprompter, ...(p.teleprompter ?? {}) },
    offline: { ...DEFAULT_PREFERENCES.offline, ...(p.offline ?? {}) },
    export: { ...DEFAULT_PREFERENCES.export, ...(p.export ?? {}) },
    library: { ...DEFAULT_PREFERENCES.library, ...(p.library ?? {}) },
  }
}
