import { route } from '@/lib/api-utils'
import { restoreLibrary } from '@/lib/repositories/life'
import { AppError } from '@/lib/errors'
import JSZip from 'jszip'

export const POST = route(async (userId, request) => {
  const contentType = request.headers.get('content-type') ?? ''
  let payload: unknown
  if (contentType.includes('zip') || request.headers.get('x-backup-format') === 'zip') {
    const bytes = Buffer.from(await request.arrayBuffer())
    try {
      const zip = await JSZip.loadAsync(bytes)
      const entry = zip.file('pulpito-pro-backup.json') ?? Object.values(zip.files).find((f) => f.name.endsWith('.json'))
      if (!entry) throw new AppError('Arquivo ZIP não contém um backup válido.', 400)
      payload = JSON.parse(await entry.async('string'))
    } catch (error) {
      if (error instanceof AppError) throw error
      throw new AppError('Não foi possível ler o arquivo ZIP de backup.', 400)
    }
  } else {
    try {
      payload = await request.json()
    } catch {
      throw new AppError('Arquivo de backup inválido.', 400)
    }
  }
  return Response.json(await restoreLibrary(userId, payload))
})
