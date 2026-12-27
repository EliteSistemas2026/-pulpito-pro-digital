export interface TipTapNode {
  type: string
  attrs?: Record<string, unknown>
  content?: TipTapNode[]
  text?: string
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>
}

export const SERMON_BLOCKS = [
  { type: 'BIBLIA', label: 'Texto bíblico', icon: 'BookOpen', color: '#C9A227' },
  { type: 'INTRODUCAO', label: 'Introdução', icon: 'Sparkles', color: '#0B1F3A' },
  { type: 'CONTEXTO', label: 'Contexto histórico', icon: 'Landmark', color: '#475569' },
  { type: 'EXEGESE', label: 'Exegese', icon: 'Search', color: '#1D4ED8' },
  { type: 'TEOLOGIA', label: 'Explicação teológica', icon: 'Scale', color: '#6D28D9' },
  { type: 'TOPICOS', label: 'Tópicos e subtópicos', icon: 'ListTree', color: '#0F766E' },
  { type: 'ILUSTRACAO', label: 'Ilustração', icon: 'Lightbulb', color: '#B45309' },
  { type: 'APLICACAO_BIBLICA', label: 'Aplicação bíblica', icon: 'BookMarked', color: '#0369A1' },
  { type: 'APLICACAO_PRATICA', label: 'Aplicação prática', icon: 'Target', color: '#15803D' },
  { type: 'CONCLUSAO', label: 'Conclusão', icon: 'Flag', color: '#334155' },
  { type: 'APELO', label: 'Apelo', icon: 'Heart', color: '#BE123C' },
  { type: 'ORACAO', label: 'Oração', icon: 'Pray', color: '#7C3AED' },
] as const

export type SermonBlockType = (typeof SERMON_BLOCKS)[number]['type']

export function blockLabel(type: string): string {
  return SERMON_BLOCKS.find((b) => b.type === type)?.label ?? type
}

export function emptyDocument(): TipTapNode {
  return { type: 'doc', content: [{ type: 'paragraph' }] }
}

export function extractPlainText(doc: unknown): string {
  if (!doc || typeof doc !== 'object') return ''
  const root = doc as TipTapNode
  const parts: string[] = []
  const walk = (node: TipTapNode) => {
    if (node.type === 'text' && node.text) parts.push(node.text)
    else if (node.type === 'hardBreak') parts.push('\n')
    else if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'listItem' || node.type === 'blockquote') parts.push('\n')
    for (const child of node.content ?? []) walk(child)
  }
  walk(root)
  return parts.join('').replace(/\n{3,}/g, '\n\n').trim()
}

export function countWords(text: string): number {
  const clean = text.trim()
  if (!clean) return 0
  return clean.split(/\s+/).length
}

export function readingMinutes(text: string, wordsPerMinute = 130): number {
  return Math.max(1, Math.round(countWords(text) / wordsPerMinute))
}

export interface Topic {
  id: string
  title: string
  level: number
  kind: 'HEADING' | 'BLOCK'
  blockType?: string
  offsetHint: number
}

/** Extrai índice de tópicos a partir de títulos e blocos ministeriais. */
export function extractTopics(doc: unknown): Topic[] {
  if (!doc || typeof doc !== 'object') return []
  const root = doc as TipTapNode
  const topics: Topic[] = []
  const walk = (node: TipTapNode, depth: number) => {
    if (node.type === 'heading') {
      const title = extractPlainText(node).trim()
      if (title) {
        topics.push({
          id: `topic-${topics.length}`,
          title,
          level: Number(node.attrs?.level ?? 1),
          kind: 'HEADING',
          offsetHint: topics.length,
        })
      }
      return
    }
    if (node.type === 'sermonBlock') {
      const type = String(node.attrs?.blockType ?? 'TOPICOS')
      const title = String(node.attrs?.label ?? blockLabel(type))
      topics.push({
        id: `topic-${topics.length}`,
        title,
        level: 1,
        kind: 'BLOCK',
        blockType: type,
        offsetHint: topics.length,
      })
    }
    for (const child of node.content ?? []) walk(child, depth + 1)
  }
  walk(root, 0)
  return topics
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function applyMarks(text: string, marks: TipTapNode['marks'] = []): string {
  return marks.reduce((acc, mark) => {
    switch (mark.type) {
      case 'bold': return `<strong>${acc}</strong>`
      case 'italic': return `<em>${acc}</em>`
      case 'underline': return `<u>${acc}</u>`
      case 'strike': return `<s>${acc}</s>`
      case 'code': return `<code>${acc}</code>`
      case 'highlight': return `<mark style="background:${escapeHtml(String(mark.attrs?.color ?? '#FDE047'))}">${acc}</mark>`
      case 'textStyle': {
        const color = mark.attrs?.color ? `color:${escapeHtml(String(mark.attrs.color))};` : ''
        const font = mark.attrs?.fontFamily ? `font-family:${escapeHtml(String(mark.attrs.fontFamily))};` : ''
        const size = mark.attrs?.fontSize ? `font-size:${escapeHtml(String(mark.attrs.fontSize))};` : ''
        return (color || font || size) ? `<span style="${color}${font}${size}">${acc}</span>` : acc
      }
      case 'link': {
        const href = String(mark.attrs?.href ?? '')
        const safe = /^(https?:|mailto:|\/|#)/i.test(href) ? href : '#'
        return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${acc}</a>`
      }
      default: return acc
    }
  }, text)
}

function nodeToHtml(node: TipTapNode): string {
  switch (node.type) {
    case 'text': return applyMarks(escapeHtml(node.text ?? ''), node.marks)
    case 'hardBreak': return '<br />'
    case 'horizontalRule': return '<hr />'
    case 'paragraph': {
      const align = String(node.attrs?.textAlign ?? '')
      const style = align && align !== 'left' ? ` style="text-align:${escapeHtml(align)}"` : ''
      return `<p${style}>${(node.content ?? []).map(nodeToHtml).join('') || '<br />'}</p>`
    }
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 2)))
      return `<h${level} data-topic="true">${(node.content ?? []).map(nodeToHtml).join('')}</h${level}>`
    }
    case 'bulletList': return `<ul>${(node.content ?? []).map(nodeToHtml).join('')}</ul>`
    case 'orderedList': return `<ol start="${Number(node.attrs?.start ?? 1)}">${(node.content ?? []).map(nodeToHtml).join('')}</ol>`
    case 'listItem': return `<li>${(node.content ?? []).map(nodeToHtml).join('')}</li>`
    case 'blockquote': return `<blockquote>${(node.content ?? []).map(nodeToHtml).join('')}</blockquote>`
    case 'codeBlock': return `<pre><code>${escapeHtml(extractPlainText(node))}</code></pre>`
    case 'image': {
      const src = String(node.attrs?.src ?? '')
      const safe = /^(https?:|data:image\/|\/)/i.test(src) ? src : ''
      return safe ? `<img src="${escapeHtml(safe)}" alt="${escapeHtml(String(node.attrs?.alt ?? ''))}" style="max-width:100%;height:auto" />` : ''
    }
    case 'table': return `<table>${(node.content ?? []).map(nodeToHtml).join('')}</table>`
    case 'tableRow': return `<tr>${(node.content ?? []).map(nodeToHtml).join('')}</tr>`
    case 'tableHeader': return `<th>${(node.content ?? []).map(nodeToHtml).join('')}</th>`
    case 'tableCell': return `<td>${(node.content ?? []).map(nodeToHtml).join('')}</td>`
    case 'sermonBlock': {
      const type = String(node.attrs?.blockType ?? 'TOPICOS')
      const label = String(node.attrs?.label ?? blockLabel(type))
      return `<section class="sermon-block" data-sermon-block="${escapeHtml(type)}"><h3 class="sermon-block-label">${escapeHtml(label)}</h3>${(node.content ?? []).map(nodeToHtml).join('')}</section>`
    }
    default: return (node.content ?? []).map(nodeToHtml).join('')
  }
}

export function jsonToHtml(doc: unknown): string {
  if (!doc || typeof doc !== 'object') return ''
  return (doc as TipTapNode).content?.map(nodeToHtml).join('') ?? ''
}

/** Converte HTML (ex.: saída do Mammoth para DOCX) em JSON compatível com TipTap. */
export function htmlToJson(html: string): TipTapNode {
  if (typeof DOMParser === 'undefined') {
    return fallbackHtmlToJson(html)
  }
  const dom = new DOMParser().parseFromString(html, 'text/html')
  const parseNode = (el: Node): TipTapNode[] => {
    if (el.nodeType === Node.TEXT_NODE) {
      const text = el.textContent ?? ''
      return text ? [{ type: 'text', text }] : []
    }
    if (el.nodeType !== Node.ELEMENT_NODE) return []
    const element = el as Element
    const tag = element.tagName.toLowerCase()
    const style = element.getAttribute('style') ?? ''
    const marks: Array<{ type: string; attrs?: Record<string, unknown> }> = []
    if (element.closest('strong,b') || /font-weight:\s*(bold|[6-9]00)/i.test(style)) marks.push({ type: 'bold' })
    if (element.closest('i,em') || /font-style:\s*italic/i.test(style)) marks.push({ type: 'italic' })
    if (element.closest('u')) marks.push({ type: 'underline' })
    if (element.closest('s,strike,del')) marks.push({ type: 'strike' })
    const color = /color:\s*(#[0-9a-f]{3,6})/i.exec(style)?.[1]
    const size = /font-size:\s*(\d+)px/i.exec(style)?.[1]
    const font = /font-family:\s*([^;]+)/i.exec(style)?.[1]?.replace(/['"]/g, '').trim()
    if (color || size || font) {
      marks.push({ type: 'textStyle', attrs: { ...(color ? { color } : {}), ...(size ? { fontSize: `${Math.round(Number(size) * 0.75)}pt` } : {}), ...(font ? { fontFamily: font } : {}) } })
    }
    const withMarks = (nodes: TipTapNode[]): TipTapNode[] =>
      marks.length ? nodes.map((n) => n.type === 'text' ? { ...n, marks: [...(n.marks ?? []), ...marks] } : n) : nodes

    const children = Array.from(element.childNodes).flatMap(parseNode)
    switch (tag) {
      case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6':
        return [{ type: 'heading', attrs: { level: Number(tag[1]) }, content: children.length ? withMarks(children) : undefined }]
      case 'p': case 'div':
        return [{ type: 'paragraph', content: withMarks(children).length ? withMarks(children) : undefined }]
      case 'ul': return [{ type: 'bulletList', content: children }]
      case 'ol': return [{ type: 'orderedList', content: children }]
      case 'li': return [{ type: 'listItem', content: children.length ? children : [{ type: 'paragraph' }] }]
      case 'blockquote': return [{ type: 'blockquote', content: children }]
      case 'hr': return [{ type: 'horizontalRule' }]
      case 'br': return [{ type: 'hardBreak' }]
      case 'img': return [{ type: 'image', attrs: { src: element.getAttribute('src'), alt: element.getAttribute('alt') ?? '' } }]
      case 'a': {
        const href = element.getAttribute('href') ?? ''
        return withMarks(children).map((n) => n.type === 'text'
          ? { ...n, marks: [...(n.marks ?? []), { type: 'link', attrs: { href } }] }
          : n)
      }
      case 'table': return [{ type: 'table', content: children }]
      case 'tr': return [{ type: 'tableRow', content: children }]
      case 'th': return [{ type: 'tableHeader', content: children }]
      case 'td': return [{ type: 'tableCell', content: children }]
      case 'span': case 'strong': case 'b': case 'i': case 'em': case 'u': case 's': case 'font':
        return children.length ? withMarks(children) : []
      default: return children
    }
  }
  const content = Array.from(dom.body.childNodes).flatMap(parseNode).filter((n) => n.type !== 'text')
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] }
}

function fallbackHtmlToJson(html: string): TipTapNode {
  const blocks = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean)
  return {
    type: 'doc',
    content: blocks.length
      ? blocks.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }))
      : [{ type: 'paragraph' }],
  }
}

export function jsonToTxt(doc: unknown): string {
  return extractPlainText(doc)
}
