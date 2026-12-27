import { route, jsonBody } from '@/lib/api-utils'
import { createFolder, listFolders, createInitialFolderStructure } from '@/lib/repositories/folders'
import { folderSchema } from '@/lib/validations/schemas'

export const GET = route(async (userId, request) => {
  const url = new URL(request.url)
  const parentParam = url.searchParams.get('pasta')
  const all = url.searchParams.get('todas') === '1'
  const includeDeleted = url.searchParams.get('lixeira') === '1'
  const parentId = parentParam === '' ? null : parentParam
  return Response.json({ folders: await listFolders(userId, { parentId: parentId ?? undefined, all, includeDeleted }) })
})

export const POST = route(async (userId, request) => {
  const body = await jsonBody(request)
  if (body.estruturaInicial === true) {
    return Response.json({ folders: await createInitialFolderStructure(userId) }, { status: 201 })
  }
  const folder = await createFolder(userId, folderSchema.parse(body))
  return Response.json({ folder }, { status: 201 })
})
