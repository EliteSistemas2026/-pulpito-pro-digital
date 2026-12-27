import { describe, expect, it } from 'vitest'
import { BIBLE_BOOKS, findReferencesInText, parseReference } from '@/lib/bible/books'

describe('Bíblia — catálogo e parser de referências', () => {
  it(' possui os 66 livros canônicos em ordem', () => {
    expect(BIBLE_BOOKS).toHaveLength(66)
    expect(BIBLE_BOOKS[0].name).toBe('Gênesis')
    expect(BIBLE_BOOKS[65].name).toBe('Apocalipse')
    expect(BIBLE_BOOKS.every((b) => b.chapters > 0 && b.verses.length === b.chapters)).toBe(true)
  })

  it('reconhece referências comuns e abreviações sem acentos', () => {
    expect(parseReference('João 3.16')?.display).toBe('João 3.16')
    expect(parseReference('Joao 3:16')?.display).toBe('João 3.16')
    expect(parseReference('Sl 23')?.display).toBe('Salmos 23')
    expect(parseReference('1 Coríntios 13.1–13')?.display).toBe('1 Coríntios 13.1-13')
    expect(parseReference('Rm 8.28-30')?.display).toBe('Romanos 8.28-30')
    expect(parseReference('1 João 4.8')?.book.name).toBe('1 João')
  })

  it('rejeita capítulos ou versículos inexistentes e referências inválidas', () => {
    expect(parseReference('João 22.1')).toBeNull()
    expect(parseReference('João 3.999')).toBeNull()
    expect(parseReference('Romanos 8.30-28')).toBeNull()
    expect(parseReference('Texto sem referência')).toBeNull()
    expect(parseReference('')).toBeNull()
  })

  it('localiza referências embutidas em texto corrido sem duplicatas', () => {
    const found = findReferencesInText('Conforme João 3.16 e Rm 8.28, e novamente João 3.16, há graça.')
    expect(found.map((f) => f.display)).toEqual(['João 3.16', 'Romanos 8.28'])
  })
})
