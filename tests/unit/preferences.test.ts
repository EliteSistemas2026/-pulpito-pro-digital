import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, mergePreferences } from '@/lib/preferences'

describe('Preferências do usuário', () => {
  it('mantém valores padrão quando não há preferências salvas', () => {
    expect(mergePreferences(undefined)).toEqual(DEFAULT_PREFERENCES)
    expect(mergePreferences({})).toEqual(DEFAULT_PREFERENCES)
  })

  it('mescla apenas as chaves informadas sem perder grupos inteiros', () => {
    const merged = mergePreferences({ pulpit: { fontSize: 32 }, timer: { soundEnabled: true } })
    expect(merged.pulpit.fontSize).toBe(32)
    expect(merged.pulpit.theme).toBe(DEFAULT_PREFERENCES.pulpit.theme)
    expect(merged.timer.soundEnabled).toBe(true)
    expect(merged.timer.defaultMinutes).toBe(DEFAULT_PREFERENCES.timer.defaultMinutes)
    expect(merged.teleprompter).toEqual(DEFAULT_PREFERENCES.teleprompter)
  })

  it('ignora grupos não reconhecidos', () => {
    const merged = mergePreferences({ desconhecido: { a: 1 }, pulpit: { margins: 12 } })
    expect(Object.keys(merged)).toEqual(Object.keys(DEFAULT_PREFERENCES))
    expect(merged.pulpit.margins).toBe(12)
  })
})
