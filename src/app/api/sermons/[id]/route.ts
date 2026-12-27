import { route, jsonBody } from '@/lib/api-utils'
import {
  getSermonWithTags, updateSermon, duplicateSermon, softDeleteSermon,
  restoreSermon, permanentDeleteSermon,
} from '@/lib/repositories/sermons'
import { sermonSchema } from '@/lib/validations/schemas'
import { AppError } from '@/lib/errors'

type Ctx = { params: Promise<{ id: string }> }

export const GET = route<Ctx>(async (userId, _request, context) => {
  const { id } = await context.params
  return Response.json(await getSermonWithTags(userId, id))
})

export const PATCH = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const sermon = await updateSermon(userId, id, sermonSchema.parse(await jsonBody(request)))
  return Response.json({ sermon })
})

export const DELETE = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const permanent = new URL(request.url).searchParams.get('definitivo') === '1'
  if (permanent) await permanentDeleteSermon(userId, id)
  else await softDeleteSermon(userId, id)
  return Response.json({ message: permanent ? 'Sermão excluído definitivamente.' : 'Sermão movido para a lixeira.' })
})

export const POST = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const body = await jsonBody(request)
  if (body.action === 'duplicar') return Response.json({ sermon: await duplicateSermon(userId, id) }, { status: 201 })
  if (body.action === 'restaurar') return Response.json({ sermon: await restoreSermon(userId, id) })
  throw new AppError('Ação desconhecida.')
})
