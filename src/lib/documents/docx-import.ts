import mammoth from 'mammoth/mammoth.browser'
import { htmlToJson, type TipTapNode } from './tiptap-utils'

export interface DocxImportResult {
  json: TipTapNode
  html: string
  warnings: string[]
}

export async function importDocx(arrayBuffer: ArrayBuffer): Promise<DocxImportResult> {
  const result = await mammoth.convertToHtml({ arrayBuffer }, {
    styleMap: [
      "p[style-name='Title'] => h1:fresh",
      "p[style-name='Subtitle'] => h2:fresh",
      "p[style-name='Heading 1'] => h1:fresh",
      "p[style-name='Heading 2'] => h2:fresh",
      "p[style-name='Heading 3'] => h3:fresh",
      "r[style-name='Strong'] => strong",
    ],
    convertImage: mammoth.images.imgElement(async (image) => {
      const buffer = await image.read('base64')
      return { src: `data:${image.contentType};base64,${buffer}` }
    }),
  })
  const warnings = result.messages.map((m) =>
    m.type === 'warning'
      ? `Formatação do Word não totalmente preservada: ${m.message}`
      : m.message,
  )
  if (!warnings.some((w) => w.toLowerCase().includes('image'))) {
    warnings.push('Elementos avançados do Word (colunas complexas, macros, cabeçalhos flutuantes, caixas de texto e numeração personalizada) podem não ser preservados integralmente. Revise o conteúdo importado.')
  }
  return { json: htmlToJson(result.value), html: result.value, warnings }
}
