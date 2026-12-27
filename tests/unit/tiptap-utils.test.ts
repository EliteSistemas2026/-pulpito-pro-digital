import { describe, expect, it } from 'vitest'
import {
  SERMON_BLOCKS, blockLabel, countWords, emptyDocument, extractPlainText,
  extractTopics, htmlToJson, jsonToHtml, jsonToTxt, readingMinutes,
} from '@/lib/documents/tiptap-utils'

describe('TipTap — utilitários de documento', () => {
  it('define os 12 blocos ministeriais', () => {
    expect(SERMON_BLOCKS).toHaveLength(12)
    expect(blockLabel('EXEGESE')).toBe('Exegese')
    expect(blockLabel('DESCONHECIDO')).toBe('DESCONHECIDO')
    expect(emptyDocument()).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
  })

  it('extrai texto plano, palavras e tempo estimado de leitura', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'A graça' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Palavra ' }, { type: 'text', text: 'viva', marks: [{ type: 'bold' }] }] },
      ],
    }
    const text = extractPlainText(doc)
    expect(text).toContain('A graça')
    expect(text).toContain('Palavra viva')
    expect(countWords(text)).toBe(4)
    expect(jsonToTxt(doc)).toBe(text)
    expect(readingMinutes('palavra '.repeat(260))).toBe(2)
    expect(countWords('   ')).toBe(0)
  })

  it('extrai índice de títulos e blocos ministeriais', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Introdução' }] },
        { type: 'sermonBlock', attrs: { blockType: 'ILUSTRACAO' }, content: [{ type: 'paragraph' }] },
      ],
    }
    const topics = extractTopics(doc)
    expect(topics).toHaveLength(2)
    expect(topics[0]).toMatchObject({ title: 'Introdução', kind: 'HEADING', level: 2 })
    expect(topics[1]).toMatchObject({ title: 'Ilustração', kind: 'BLOCK', blockType: 'ILUSTRACAO' })
  })

  it('converte JSON em HTML com escape e sanitização de links', () => {
    const html = jsonToHtml({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [
          { type: 'text', text: '<script>alert(1)</script>', marks: [{ type: 'bold' }] },
          { type: 'text', text: 'site', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] },
        ] },
        { type: 'sermonBlock', attrs: { blockType: 'APLICACAO' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Aplicar' }] }] },
      ],
    })
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('<strong>&lt;script&gt;')
    expect(html).toContain('href="#"')
    expect(html).not.toContain('javascript:')
    expect(html).toContain('data-sermon-block="APLICACAO"')
  })

  it('converte HTML em JSON compatível (fallback sem DOMParser)', () => {
    const doc = htmlToJson('<h2>Título</h2><p>Primeiro <strong>parágrafo</strong></p><ul><li>Item</li></ul>')
    expect(doc.type).toBe('doc')
    expect(extractPlainText(doc)).toContain('Título')
    expect(extractPlainText(doc)).toContain('Primeiro parágrafo')
    expect(extractPlainText(doc)).toContain('Item')
  })
})
