import { route } from '@/lib/api-utils'
import { listDocuments, createDocument } from '@/lib/repositories/documents'
import { validateUpload, objectKey, putObject } from '@/lib/storage'
import { importDocx } from '@/lib/documents/docx-import'
import { htmlToJson, extractPlainText } from '@/lib/documents/tiptap-utils'
import { AppError } from '@/lib/errors'
import type { DocumentKind } from '@/lib/types'

export const GET = route(async (userId, request) => {
  const params = new URL(request.url).searchParams
  const folderParam = params.get('pasta')
  const kind = params.get('tipo') as DocumentKind | null
  return Response.json({
    documents: await listDocuments(userId, {
      folderId: folderParam === '' ? null : folderParam ?? undefined,
      includeDeleted: params.get('lixeira') === '1',
      kind: kind && ['DOCX', 'PDF', 'IMAGEM', 'OUTRO'].includes(kind) ? kind : undefined,
    }),
  })
})

export const POST = route(async (userId, request) => {
  const contentType = request.headers.get('content-type') ?? ''
  if (!contentType.includes('multipart/form-data')) {
    throw new AppError('Envie o arquivo como multipart/form-data.', 400)
  }
  const form = await request.formData()
  const file = form.get('arquivo')
  if (!(file instanceof File)) throw new AppError('Selecione um arquivo para enviar.', 400)
  const bytes = Buffer.from(await file.arrayBuffer())
  const validated = validateUpload({ name: file.name, type: file.type, size: file.size, bytes })
  const folderId = typeof form.get('pastaId') === 'string' && form.get('pastaId') ? String(form.get('pastaId')) : null
  const key = objectKey(userId, validated.name)
  await putObject(key, validated.bytes, validated.mimeType)

  let content: Record<string, unknown> | null = null
  let plainText: string | null = null
  let importWarnings: string[] = []
  let pageCount: number | null = null

  if (validated.kind === 'DOCX') {
    try {
      const imported = await importDocx(validated.bytes.buffer.slice(
        validated.bytes.byteOffset, validated.bytes.byteOffset + validated.bytes.byteLength,
      ) as ArrayBuffer)
      content = imported.json as unknown as Record<string, unknown>
      plainText = extractPlainText(content)
      importWarnings = imported.warnings
    } catch (error) {
      importWarnings = [`Não foi possível extrair o conteúdo editável do DOCX: ${error instanceof Error ? error.message : 'erro desconhecido'}`]
    }
  } else if (validated.kind === 'PDF') {
    try {
      const pdfLib = await import('pdf-lib')
      const pdf = await pdfLib.PDFDocument.load(validated.bytes)
      pageCount = pdf.getPageCount()
    } catch {
      importWarnings = ['Não foi possível contar as páginas deste PDF.']
    }
  } else if (validated.kind === 'IMAGEM') {
    // Imagens são armazenadas e visualizadas sem extração de texto.
  }
  void htmlToJson

  const document = await createDocument(userId, {
    name: validated.name,
    kind: validated.kind,
    mimeType: validated.mimeType,
    sizeBytes: validated.size,
    storageKey: key,
    folderId,
    pageCount,
    content,
    plainText,
    importWarnings,
  })
  return Response.json({ document }, { status: 201 })
})
