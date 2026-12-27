import { route, jsonBody } from '@/lib/api-utils'
import { getFolder, updateFolder, softDeleteFolder, duplicateFolder, getFolderBreadcrumbs } from '@/lib/repositories/folders'
import { AppError } from '@/lib/errors'
import { z } from 'zod'

type Ctx = { params: Promise<{ id: string }> }

export const GET = route<Ctx>(async (userId, _request, context) => {
  const { id } = await context.params
  const [folder, breadcrumbs] = await Promise.all([getFolder(userId, id), getFolderBreadcrumbs(userId, id)])
  return Response.json({ folder, breadcrumbs })
})

export const PATCH = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const body = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    parentId: z.string().uuid().nullable().optional(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    icon: z.string().max(40).optional(),
    isFavorite: z.boolean().optional(),
    expectedVersion: z.number().int().optional(),
  }).parse(await jsonBody(request))
  return Response.json({ folder: await updateFolder(userId, id, body) })
})

export const DELETE = route<Ctx>(async (userId, _request, context) => {
  const { id } = await context.params
  await softDeleteFolder(userId, id)
  return Response.json({ message: 'Pasta movida para a lixeira.' })
})

export const POST = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const body = await jsonBody(request)
  if (body.action === 'duplicar') {
    return Response.json({ folder: await duplicateFolder(userId, id) }, { status: 201 })
  }
  throw new AppError('Ação desconhecida.')
})
