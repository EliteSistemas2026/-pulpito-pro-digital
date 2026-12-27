import { route, jsonBody } from '@/lib/api-utils'
import { listTrash } from '@/lib/repositories/life'
import { restoreSermon, softDeleteSermon, permanentDeleteSermon } from '@/lib/repositories/sermons'
import { restoreFolder, softDeleteFolder, purgeExpiredTrash } from '@/lib/repositories/folders'
import { restoreDocument, softDeleteDocument, permanentDeleteDocument } from '@/lib/repositories/documents'
import { AppError } from '@/lib/errors'

export const GET = route(async (userId) => {
  await purgeExpiredTrash(userId)
  return Response.json({ items: await listTrash(userId) })
})

export const POST = route(async (userId, request) => {
  const body = await jsonBody(request)
  const action = String(body.action ?? '')
  const type = String(body.type ?? '')
  const id = typeof body.id === 'string' ? body.id : ''

  if (action === 'restaurar') {
    if (!id) throw new AppError('Informe o item.')
    if (type === 'SERMON') await restoreSermon(userId, id)
    else if (type === 'FOLDER') await restoreFolder(userId, id)
    else if (type === 'DOCUMENT') await restoreDocument(userId, id)
    else throw new AppError('Tipo inválido.')
    return Response.json({ message: 'Item restaurado com sucesso.' })
  }
  if (action === 'excluir-definitivo') {
    if (!id) throw new AppError('Informe o item.')
    if (type === 'SERMON') await permanentDeleteSermon(userId, id)
    else if (type === 'DOCUMENT') await permanentDeleteDocument(userId, id)
    else if (type === 'FOLDER') {
      const { db } = await import('@/lib/repositories/core')
      await db().deleteMany('folders', { id, userId })
    } else throw new AppError('Tipo inválido.')
    return Response.json({ message: 'Item excluído definitivamente.' })
  }
  if (action === 'esvaziar') {
    const items = await listTrash(userId)
    for (const item of items) {
      if (item.type === 'SERMON') await permanentDeleteSermon(userId, item.id)
      else if (item.type === 'DOCUMENT') await permanentDeleteDocument(userId, item.id)
      else {
        const { db } = await import('@/lib/repositories/core')
        await db().deleteMany('folders', { id: item.id, userId })
      }
    }
    return Response.json({ message: `${items.length} itens removidos definitivamente.`, count: items.length })
  }
  if (action === 'mover-lixeira') {
    if (!id) throw new AppError('Informe o item.')
    if (type === 'SERMON') await softDeleteSermon(userId, id)
    else if (type === 'FOLDER') await softDeleteFolder(userId, id)
    else if (type === 'DOCUMENT') await softDeleteDocument(userId, id)
    else throw new AppError('Tipo inválido.')
    return Response.json({ message: 'Item movido para a lixeira.' })
  }
  throw new AppError('Ação desconhecida.', 400)
})
