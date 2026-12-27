import { route, jsonBody } from '@/lib/api-utils'
import { getSermon, listSermonVersions, createSermonVersion, restoreSermonVersion } from '@/lib/repositories/sermons'
import { AppError } from '@/lib/errors'

type Ctx = { params: Promise<{ id: string }> }

export const GET = route<Ctx>(async (userId, _request, context) => {
  const { id } = await context.params
  return Response.json({ versions: await listSermonVersions(userId, id) })
})

export const POST = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const body = await jsonBody(request)
  const sermon = await getSermon(userId, id)
  const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 120) : 'Marco salvo manualmente'
  const note = typeof body.note === 'string' ? body.note.slice(0, 2000) : null
  const version = await createSermonVersion(userId, sermon, label, true, note ?? undefined)
  return Response.json({ version }, { status: 201 })
})

export const PATCH = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const body = await jsonBody(request)
  if (typeof body.versionId !== 'string') throw new AppError('Informe a versão a restaurar.', 400)
  const sermon = await restoreSermonVersion(userId, id, body.versionId)
  return Response.json({ sermon })
})
