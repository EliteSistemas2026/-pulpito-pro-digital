import { promises as fs } from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { AppError } from '@/lib/errors'

const UPLOAD_DIR = path.join(process.cwd(), '.data', 'uploads')
const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_MB ?? 50) * 1024 * 1024

export interface ValidatedFile {
  name: string
  mimeType: string
  size: number
  bytes: Buffer
  kind: 'DOCX' | 'PDF' | 'IMAGEM' | 'OUTRO'
  extension: string
}

const ALLOWED: Record<string, { mime: string[]; ext: string[]; kind: ValidatedFile['kind'] }> = {
  DOCX: {
    mime: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip', 'application/octet-stream'],
    ext: ['.docx'],
    kind: 'DOCX',
  },
  PDF: { mime: ['application/pdf', 'application/octet-stream'], ext: ['.pdf'], kind: 'PDF' },
  IMAGEM: { mime: ['image/png', 'image/jpeg', 'image/webp'], ext: ['.png', '.jpg', '.jpeg', '.webp'], kind: 'IMAGEM' },
}

function detectSignature(buffer: Buffer): 'DOCX' | 'PDF' | 'PNG' | 'JPEG' | 'WEBP' | null {
  if (buffer.length < 12) return null
  if (buffer.subarray(0, 4).equals(Buffer.from('%PDF'))) return 'PDF'
  // DOCX é um pacote ZIP com [Content_Types].xml
  if (buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
    const head = buffer.subarray(0, Math.min(buffer.length, 4096)).toString('latin1')
    if (head.includes('word/') || head.includes('[Content_Types].xml')) return 'DOCX'
  }
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'PNG'
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'JPEG'
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'WEBP'
  return null
}

export function validateUpload(file: { name: string; type: string; size: number; bytes: Buffer }): ValidatedFile {
  const name = path.basename(file.name).replace(/[^\w.\- ()À-ÿ]/g, '_').slice(0, 160)
  const ext = path.extname(name).toLowerCase()
  if (file.size === 0) throw new AppError('O arquivo está vazio.')
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new AppError(`O arquivo excede o limite de ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB.`, 413, 'FILE_TOO_LARGE')
  }
  const signature = detectSignature(file.bytes)
  if (!signature) throw new AppError('Formato de arquivo não suportado. Envie DOCX, PDF, PNG, JPG ou WEBP.', 415, 'UNSUPPORTED_FILE')
  const expected = ALLOWED[signature === 'PNG' || signature === 'JPEG' || signature === 'WEBP' ? 'IMAGEM' : signature]
  if (!expected.ext.includes(ext)) {
    throw new AppError(`A extensão "${ext}" não corresponde ao conteúdo do arquivo (${signature}).`, 415, 'MIME_MISMATCH')
  }
  if (file.type && !expected.mime.includes(file.type) && file.type !== 'application/octet-stream') {
    throw new AppError('O tipo informado não corresponde ao conteúdo do arquivo.', 415, 'MIME_MISMATCH')
  }
  return {
    name,
    mimeType: expected.mime[0],
    size: file.size,
    bytes: file.bytes,
    kind: expected.kind,
    extension: ext,
  }
}

export function objectKey(userId: string, filename: string): string {
  const safe = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_')
  return `users/${userId}/${crypto.randomUUID()}-${safe}`
}

export function usesBlob(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN)
}

export async function putObject(key: string, bytes: Buffer, contentType: string): Promise<void> {
  if (usesBlob()) {
    const { put } = await import('@vercel/blob')
    await put(key, bytes, {
      access: 'private',
      contentType,
      addRandomSuffix: false,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    })
    return
  }
  const target = path.join(UPLOAD_DIR, key)
  await fs.mkdir(path.dirname(target), { recursive: true })
  await fs.writeFile(target, bytes)
}

export async function getObject(key: string): Promise<Buffer> {
  if (usesBlob()) {
    const { get } = await import('@vercel/blob')
    const result = await get(key, { access: 'private', token: process.env.BLOB_READ_WRITE_TOKEN })
    if (!result || result.statusCode !== 200 || !result.stream) {
      throw new AppError('Arquivo não encontrado no armazenamento.', 404)
    }
    return Buffer.from(await new Response(result.stream).arrayBuffer())
  }
  const safe = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, '')
  const target = path.join(UPLOAD_DIR, safe)
  if (!target.startsWith(UPLOAD_DIR)) throw new AppError('Chave de arquivo inválida.', 400)
  return fs.readFile(target)
}

export async function deleteObject(key: string): Promise<void> {
  if (usesBlob()) {
    const { del } = await import('@vercel/blob')
    await del(key, { token: process.env.BLOB_READ_WRITE_TOKEN })
    return
  }
  const safe = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, '')
  const target = path.join(UPLOAD_DIR, safe)
  if (!target.startsWith(UPLOAD_DIR)) return
  await fs.unlink(target).catch(() => undefined)
}

/** Processa o handshake de upload direto do cliente ao Vercel Blob (somente quando configurado). */
export async function handleDirectUpload(userId: string, request: Request, body: unknown) {
  if (!usesBlob()) throw new AppError('Armazenamento em nuvem não configurado neste servidor.', 503, 'BLOB_NOT_CONFIGURED')
  const { handleUpload } = await import('@vercel/blob/client')
  return handleUpload({
    token: process.env.BLOB_READ_WRITE_TOKEN!,
    request,
    body: body as Parameters<typeof handleUpload>[0]['body'],
    onBeforeGenerateToken: async (pathname: string) => {
      if (!pathname.startsWith(`users/${userId}/`)) {
        throw new AppError('Caminho de upload não autorizado.', 403)
      }
      return {
        maximumSizeInBytes: MAX_UPLOAD_BYTES,
        addRandomSuffix: false,
        tokenPayload: JSON.stringify({ userId, pathname }),
      }
    },
    onUploadCompleted: async () => undefined,
  })
}
