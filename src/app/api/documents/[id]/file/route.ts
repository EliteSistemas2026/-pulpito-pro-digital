import { route } from '@/lib/api-utils'
import { getDocument } from '@/lib/repositories/documents'
import { getObject } from '@/lib/storage'
import { AppError } from '@/lib/errors'

type Ctx = { params: Promise<{ id: string }> }

export const GET = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const document = await getDocument(userId, id)
  const url = new URL(request.url)
  const original = url.searchParams.get('original') === '1'
  const download = url.searchParams.get('download') === '1'
  const key = original && document.originalStorageKey ? document.originalStorageKey : document.storageKey
  let bytes: Buffer
  try {
    bytes = await getObject(key)
  } catch {
    throw new AppError('O arquivo físico não está disponível no armazenamento.', 404)
  }
  const filename = original && document.originalName ? document.originalName : document.name
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': document.mimeType || 'application/octet-stream',
      'Content-Length': String(bytes.length),
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  })
})
