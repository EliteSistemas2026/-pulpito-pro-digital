import {
  AlignmentType, Document, Footer, Header, HeadingLevel, ImageRun, PageNumber, Packer,
  Paragraph, Table, TableCell, TableRow, TextRun, WidthType, type IParagraphOptions,
} from 'docx'
import type { TipTapNode } from './tiptap-utils'
import { blockLabel, extractPlainText, jsonToHtml } from './tiptap-utils'

export interface ExportOptions {
  title: string
  subtitle?: string | null
  mainVerse?: string | null
  author?: string | null
  header?: string
  footer?: string
  pageNumbers?: boolean
  paperSize?: 'A4' | 'LETTER'
  marginMm?: number
}

type Block = { kind: 'paragraph'; spec: IParagraphOptions } | { kind: 'table'; rows: TableRow[] }

function runs(node: TipTapNode): TextRun[] {
  if (node.type === 'hardBreak') return [new TextRun({ break: 1 })]
  if (node.type === 'text') {
    const marks = node.marks ?? []
    const style = marks.find((m) => m.type === 'textStyle')?.attrs ?? {}
    return [new TextRun({
      text: node.text ?? '',
      bold: marks.some((m) => m.type === 'bold'),
      italics: marks.some((m) => m.type === 'italic'),
      underline: marks.some((m) => m.type === 'underline') ? {} : undefined,
      strike: marks.some((m) => m.type === 'strike'),
      color: style.color ? String(style.color).replace('#', '') : undefined,
      font: style.fontFamily ? String(style.fontFamily) : undefined,
      size: style.fontSize ? Math.round(parseFloat(String(style.fontSize)) * 2) : undefined,
      highlight: marks.some((m) => m.type === 'highlight') ? 'yellow' : undefined,
    })]
  }
  return (node.content ?? []).flatMap(runs)
}

function align(attrs?: Record<string, unknown>) {
  const value = String(attrs?.textAlign ?? 'left')
  if (value === 'center') return AlignmentType.CENTER
  if (value === 'right') return AlignmentType.RIGHT
  if (value === 'justify') return AlignmentType.JUSTIFIED
  return AlignmentType.LEFT
}

function toBlocks(node: TipTapNode, depth = 0): Block[] {
  switch (node.type) {
    case 'paragraph':
      return [{ kind: 'paragraph', spec: { alignment: align(node.attrs), spacing: { after: 140, line: 320 }, children: (node.content ?? []).flatMap(runs) } }]
    case 'heading': {
      const level = Math.min(4, Math.max(1, Number(node.attrs?.level ?? 2)))
      const levels = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4]
      return [{ kind: 'paragraph', spec: { heading: levels[level - 1], spacing: { before: 260, after: 140 }, alignment: align(node.attrs), children: (node.content ?? []).flatMap(runs) } }]
    }
    case 'bulletList':
      return (node.content ?? []).flatMap((li) =>
        toBlocks(li, depth).map((b) => b.kind === 'paragraph'
          ? { kind: 'paragraph' as const, spec: { ...b.spec, bullet: { level: depth }, indent: { left: 360 + depth * 240 } } }
          : b),
      )
    case 'orderedList':
      return (node.content ?? []).flatMap((li) =>
        toBlocks(li, depth).map((b) => b.kind === 'paragraph'
          ? { kind: 'paragraph' as const, spec: { ...b.spec, numbering: { reference: 'sermon-list', level: depth }, indent: { left: 360 + depth * 240 } } }
          : b),
      )
    case 'listItem':
      return (node.content ?? []).flatMap((child) => toBlocks(child, depth))
    case 'blockquote':
      return (node.content ?? []).flatMap((child) =>
        toBlocks(child, depth).map((b) => b.kind === 'paragraph'
          ? { kind: 'paragraph' as const, spec: { ...b.spec, indent: { left: 480 }, border: { left: { style: 'single', size: 12, color: 'C9A227', space: 8 } } } }
          : b),
      )
    case 'horizontalRule':
      return [{ kind: 'paragraph', spec: { border: { bottom: { style: 'single', size: 6, color: 'CBD5E1', space: 4 } }, spacing: { before: 160, after: 160 }, children: [] } }]
    case 'table': {
      const rows = (node.content ?? []).filter((r) => r.type === 'tableRow').map((row) =>
        new TableRow({
          children: (row.content ?? []).map((cell) =>
            new TableCell({
              width: { size: Math.round(100 / Math.max(1, (row.content ?? []).length)), type: WidthType.PERCENTAGE },
              children: (cell.content ?? []).flatMap((p) => toBlocks(p).map((b) => new Paragraph(b.kind === 'paragraph' ? b.spec : { children: [] }))),
            }),
          ),
        }),
      )
      return rows.length ? [{ kind: 'table', rows }] : []
    }
    case 'sermonBlock': {
      const label = String(node.attrs?.label ?? blockLabel(String(node.attrs?.blockType ?? '')))
      return [
        { kind: 'paragraph' as const, spec: {
          spacing: { before: 280, after: 100 },
          border: { bottom: { style: 'single', size: 8, color: 'C9A227', space: 4 } },
          children: [new TextRun({ text: label.toUpperCase(), bold: true, color: '0B1F3A', size: 22 })],
        } },
        ...(node.content ?? []).flatMap((child) => toBlocks(child, depth)),
      ]
    }
    case 'image': {
      const src = String(node.attrs?.src ?? '')
      if (/^data:image\/(png|jpeg|jpg);base64,/i.test(src)) {
        const base64 = src.split(',')[1]
        return [{ kind: 'paragraph', spec: { children: [new ImageRun({
          type: 'png', data: Buffer.from(base64, 'base64'), transformation: { width: 480, height: 320 },
        })] } }]
      }
      return [{ kind: 'paragraph', spec: { children: [new TextRun({ text: `[Imagem: ${String(node.attrs?.alt ?? src)}]`, italics: true, color: '64748B' })] } }]
    }
    default:
      return (node.content ?? []).flatMap((child) => toBlocks(child, depth))
  }
}

export async function exportToDocx(doc: unknown, options: ExportOptions): Promise<Blob> {
  const margin = options.marginMm ?? 20
  const children: Array<Paragraph | Table> = []
  if (options.title) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [new TextRun({ text: options.title, bold: true, size: 40, color: '0B1F3A', font: 'Georgia' })],
    }))
  }
  if (options.subtitle) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [new TextRun({ text: options.subtitle, italics: true, size: 24, color: '475569' })],
    }))
  }
  if (options.mainVerse) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 220 },
      border: { bottom: { style: 'single', size: 6, color: 'C9A227', space: 8 } },
      children: [new TextRun({ text: options.mainVerse, bold: true, size: 22, color: 'C9A227' })],
    }))
  }
  const root = doc as TipTapNode
  for (const node of root?.content ?? []) {
    for (const block of toBlocks(node)) {
      children.push(block.kind === 'paragraph' ? new Paragraph(block.spec) : new Table({ rows: block.rows, width: { size: 100, type: WidthType.PERCENTAGE } }))
    }
  }
  if (options.author) {
    children.push(new Paragraph({
      spacing: { before: 300 },
      alignment: AlignmentType.RIGHT,
      children: [new TextRun({ text: options.author, italics: true, size: 20, color: '64748B' })],
    }))
  }

  const pageNumberRight = [
    new TextRun({ text: options.footer ? `${options.footer}  |  ` : '', size: 16, color: '64748B' }),
    ...(options.pageNumbers !== false ? [new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '64748B' })] : []),
  ]

  const document = new Document({
    creator: options.author ?? 'Púlpito Pro Digital',
    title: options.title || 'Sermão',
    numbering: {
      config: [{
        reference: 'sermon-list',
        levels: [{
          level: 0, format: 'decimal', text: '%1.', alignment: AlignmentType.START,
          style: { paragraph: { indent: { left: 360, hanging: 240 } } },
        }],
      }],
    },
    sections: [{
      properties: {
        page: {
          size: options.paperSize === 'LETTER' ? { width: 12240, height: 15840 } : { width: 11906, height: 16838 },
          margin: { top: margin * 56.7, bottom: margin * 56.7, left: margin * 56.7, right: margin * 56.7 },
        },
      },
      headers: options.header
        ? { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: options.header, size: 16, color: '64748B' })] })] }) }
        : undefined,
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: pageNumberRight })] }) },
      children,
    }],
  })
  return Packer.toBlob(document)
}

export function exportToTxt(doc: unknown, options: ExportOptions): Blob {
  const lines: string[] = []
  if (options.title) lines.push(options.title.toUpperCase())
  if (options.subtitle) lines.push(options.subtitle)
  if (options.mainVerse) lines.push(`Texto principal: ${options.mainVerse}`)
  lines.push('')
  lines.push(extractPlainText(doc))
  if (options.author) lines.push('', `— ${options.author}`)
  return new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
}

export function exportToHtml(doc: unknown, options: ExportOptions): Blob {
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${options.title}</title>
<style>body{font-family:Georgia,serif;max-width:760px;margin:40px auto;line-height:1.75;color:#0f172a}h1,h2,h3{color:#0B1F3A}blockquote{border-left:3px solid #C9A227;padding-left:16px;color:#475569}table{border-collapse:collapse;width:100%}td,th{border:1px solid #cbd5e1;padding:8px}.sermon-block-label{color:#C9A227;text-transform:uppercase;letter-spacing:.05em;font-size:.8rem}</style>
</head><body><h1>${options.title}</h1>${options.subtitle ? `<p><em>${options.subtitle}</em></p>` : ''}${options.mainVerse ? `<p><strong>${options.mainVerse}</strong></p>` : ''}${jsonToHtml(doc)}</body></html>`
  return new Blob([html], { type: 'text/html;charset=utf-8' })
}
