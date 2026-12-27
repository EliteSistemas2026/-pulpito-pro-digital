import { describe, expect, it } from 'vitest'
import { cn, formatBytes, formatClock, formatDate, formatDateTime, relativeDate } from '@/lib/utils'

describe('Utilitários de formatação', () => {
  it('combina classes CSS sem conflitos', () => {
    expect(cn('p-2', 'p-4', false && 'hidden', undefined)).toBe('p-4')
  })

  it('formata bytes e relógio do timer', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatClock(0)).toBe('00:00')
    expect(formatClock(65)).toBe('01:05')
    expect(formatClock(3661)).toBe('01:01:01')
    expect(formatClock(-5)).toBe('00:00')
  })

  it('formata datas e tempo relativo em pt-BR', () => {
    expect(formatDate(null)).toBe('—')
    expect(formatDateTime('invalida')).toBe('—')
    expect(formatDate('2026-03-15T12:00:00Z')).toContain('2026')
    expect(relativeDate(new Date(Date.now() - 5000))).toBe('agora')
    expect(relativeDate(new Date(Date.now() - 3 * 60 * 1000))).toBe('há 3 min')
    expect(relativeDate(new Date(Date.now() - 2 * 60 * 60 * 1000))).toBe('há 2 h')
    expect(relativeDate(new Date(Date.now() - 2 * 24 * 60 * 60 * 1000))).toContain('2 dias')
  })
})
