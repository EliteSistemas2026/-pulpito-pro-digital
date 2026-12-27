import { PDFDocument, StandardFonts, rgb, type RGB } from 'pdf-lib'

export interface PdfAnnotationInput {
  type: 'HIGHLIGHT' | 'NOTE' | 'BOOKMARK' | 'MARK'
  page: number
  color: string
  text?: string | null
  rects?: unknown
  comment?: string | null
}

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255
  return rgb(Number.isFinite(r) ? r : 1, Number.isFinite(g) ? g : 0.85, Number.isFinite(b) ? b : 0.2)
}

/** Exporta uma cópia do PDF com marcações, destaques e comentários aplicados. */
export async function exportAnnotatedPdf(originalBytes: Uint8Array, annotations: PdfAnnotationInput[]): Promise<Blob> {
  const pdfDoc = await PDFDocument.load(originalBytes)
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const pages = pdfDoc.getPages()
  for (const annotation of annotations) {
    const page = pages[annotation.page - 1]
    if (!page) continue
    const { width, height } = page.getSize()
    const color = hexToRgb(annotation.color)
    const rects = Array.isArray(annotation.rects) ? annotation.rects as Array<{ x: number; y: number; width: number; height: number }> : []
    if (annotation.type === 'HIGHLIGHT' && rects.length) {
      for (const rect of rects) {
        page.drawRectangle({
          x: rect.x,
          y: height - rect.y - rect.height,
          width: Math.max(1, rect.width),
          height: Math.max(1, rect.height),
          color,
          opacity: 0.3,
        })
      }
    } else if (annotation.type === 'BOOKMARK' || annotation.type === 'MARK') {
      page.drawRectangle({ x: width - 18, y: height - 26, width: 12, height: 12, color })
    }
    if (annotation.comment) {
      const lines = annotation.comment.match(/.{1,70}(\s|$)/g)?.slice(0, 4) ?? []
      lines.forEach((line, index) => {
        page.drawText(line.trim(), {
          x: 18,
          y: 24 - index * 12,
          size: 9,
          font,
          color: rgb(0.2, 0.2, 0.2),
        })
      })
    }
  }
  const bytes = await pdfDoc.save()
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' })
}

/** Extrai texto de todas as páginas para conversão em sermão editável. */
export async function extractPdfText(bytes: Uint8Array, onProgress?: (page: number, total: number) => void): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise
  const parts: string[] = []
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
    const page = await doc.getPage(pageNumber)
    const content = await page.getTextContent()
    let lastY: number | null = null
    let line = ''
    for (const item of content.items) {
      if (!('str' in item)) continue
      const y = item.transform?.[5] ?? 0
      if (lastY !== null && Math.abs(y - lastY) > 4) {
        if (line.trim()) parts.push(line.trim())
        line = ''
      }
      line += `${item.str} `
      lastY = y
    }
    if (line.trim()) parts.push(line.trim())
    parts.push('')
    onProgress?.(pageNumber, doc.numPages)
  }
  await doc.destroy()
  return parts.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
