import type { TipTapNode } from './tiptap-utils'
import { blockLabel } from './tiptap-utils'
import type { ExportOptions } from './docx-export'

type Content = Record<string, unknown>

function styledRuns(node: TipTapNode): Content[] {
  if (node.type === 'text') {
    const marks = node.marks ?? []
    const style = marks.find((m) => m.type === 'textStyle')?.attrs ?? {}
    return [{
      text: node.text ?? '',
      bold: marks.some((m) => m.type === 'bold'),
      italics: marks.some((m) => m.type === 'italic'),
      decoration: marks.some((m) => m.type === 'underline') ? 'underline'
        : marks.some((m) => m.type === 'strike') ? 'lineThrough' : undefined,
      color: style.color ? String(style.color).replace('#', '') : undefined,
      font: style.fontFamily ? 'Roboto' : undefined,
      fontSize: style.fontSize ? Math.max(8, Math.round(parseFloat(String(style.fontSize)) * 0.75)) : undefined,
      background: marks.some((m) => m.type === 'highlight') ? '#FEF08A' : undefined,
    }]
  }
  if (node.type === 'hardBreak') return [{ text: '\n' }]
  if (node.type === 'image') {
    const src = String(node.attrs?.src ?? '')
    if (/^data:image\/(png|jpeg|jpg);base64,/i.test(src)) return [{ image: src, fit: [420, 280] }]
    return []
  }
  return (node.content ?? []).flatMap(styledRuns)
}

function toContent(node: TipTapNode): Content[] {
  switch (node.type) {
    case 'paragraph':
      return [{ text: styledRuns(node), margin: [0, 0, 0, 8], alignment: String(node.attrs?.textAlign ?? 'left') as 'left' }]
    case 'heading': {
      const level = Math.min(4, Math.max(1, Number(node.attrs?.level ?? 2)))
      return [{ text: styledRuns(node), style: `heading${level}`, margin: [0, 12, 0, 6] }]
    }
    case 'bulletList':
      return [{ ul: (node.content ?? []).map((li) => ({ text: (li.content ?? []).flatMap(toContent).flatMap((c) => Array.isArray(c.text) ? c.text : [c]) })) }]
    case 'orderedList':
      return [{ ol: (node.content ?? []).map((li) => ({ text: (li.content ?? []).flatMap(toContent).flatMap((c) => Array.isArray(c.text) ? c.text : [c]) })) }]
    case 'listItem':
      return (node.content ?? []).flatMap(toContent)
    case 'blockquote':
      return [{
        columns: [{ width: 3, canvas: [{ type: 'rect', x: 0, y: 0, w: 3, h: 20, color: '#C9A227' }] }, { width: '*', text: (node.content ?? []).flatMap(toContent), margin: [10, 0, 0, 0] }],
        margin: [0, 4, 0, 10],
      }]
    case 'horizontalRule':
      return [{ canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 1, lineColor: '#CBD5E1' }], margin: [0, 10, 0, 10] }]
    case 'table': {
      const body = (node.content ?? []).filter((r) => r.type === 'tableRow').map((row) =>
        (row.content ?? []).map((cell) => ({ text: (cell.content ?? []).flatMap(toContent), margin: [5, 5, 5, 5] })),
      )
      return body.length ? [{ table: { body, widths: Array(body[0].length).fill('*') }, layout: 'lightHorizontalLines', margin: [0, 8, 0, 12] }] : []
    }
    case 'sermonBlock': {
      const label = String(node.attrs?.label ?? blockLabel(String(node.attrs?.blockType ?? '')))
      return [
        { text: label.toUpperCase(), bold: true, color: '#C9A227', fontSize: 10, margin: [0, 14, 0, 4] },
        ...(node.content ?? []).flatMap(toContent),
      ]
    }
    case 'image': {
      const src = String(node.attrs?.src ?? '')
      return /^data:image\/(png|jpeg|jpg);base64,/i.test(src) ? [{ image: src, fit: [420, 260], margin: [0, 8, 0, 8] }] : []
    }
    default:
      return (node.content ?? []).flatMap(toContent)
  }
}

export async function exportToPdf(doc: unknown, options: ExportOptions): Promise<Blob> {
  const pdfMakeModule = await import('pdfmake/build/pdfmake')
  const vfsModule = await import('pdfmake/build/vfs_fonts')
  const pdfMake = pdfMakeModule.default ?? pdfMakeModule
  const vfs = (vfsModule as unknown as { default?: { pdfMake?: unknown }; pdfMake?: unknown }).default?.pdfMake
    ?? (vfsModule as unknown as { pdfMake?: unknown }).pdfMake
  pdfMake.vfs = vfs as Record<string, string>

  const content: Content[] = []
  if (options.title) content.push({ text: options.title, style: 'title', alignment: 'center', margin: [0, 0, 0, 8] })
  if (options.subtitle) content.push({ text: options.subtitle, style: 'subtitle', alignment: 'center', margin: [0, 0, 0, 8] })
  if (options.mainVerse) content.push({ text: options.mainVerse, style: 'verse', alignment: 'center', margin: [0, 0, 0, 16] })
  const root = doc as TipTapNode
  for (const node of root?.content ?? []) content.push(...toContent(node))
  if (options.author) content.push({ text: options.author, italics: true, alignment: 'right', margin: [0, 20, 0, 0], color: '#64748B' })

  const margin = options.marginMm ?? 20
  const docDefinition: Content = {
    pageSize: options.paperSize === 'LETTER' ? 'LETTER' : 'A4',
    pageMargins: [margin, margin, margin, margin],
    content,
    styles: {
      title: { fontSize: 24, bold: true, color: '#0B1F3A' },
      subtitle: { fontSize: 12, italics: true, color: '#475569' },
      verse: { fontSize: 11, bold: true, color: '#A8841E' },
      heading1: { fontSize: 18, bold: true, color: '#0B1F3A' },
      heading2: { fontSize: 15, bold: true, color: '#0B1F3A' },
      heading3: { fontSize: 13, bold: true, color: '#1E293B' },
      heading4: { fontSize: 12, bold: true, color: '#334155' },
    },
    defaultStyle: { font: 'Roboto', fontSize: 11, lineHeight: 1.45, color: '#1E293B' },
    header: options.header ? { text: options.header, alignment: 'center', fontSize: 8, color: '#94A3B8', margin: [margin, 10, margin, 0] } : undefined,
    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        { text: options.footer ?? '', fontSize: 8, color: '#94A3B8', alignment: 'left', margin: [margin, 0, 0, 0] },
        ...(options.pageNumbers !== false
          ? [{ text: `${currentPage} / ${pageCount}`, fontSize: 8, color: '#94A3B8', alignment: 'right', margin: [0, 0, margin, 0] }]
          : []),
      ],
    }),
  }

  return new Promise<Blob>((resolve, reject) => {
    try {
      const instance = pdfMake.createPdf(docDefinition as unknown as Parameters<typeof pdfMake.createPdf>[0])
      instance.getBlob((blob: Blob) => resolve(blob))
    } catch (error) {
      reject(error)
    }
  })
}
