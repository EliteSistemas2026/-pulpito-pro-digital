import { route, jsonBody } from '@/lib/api-utils'
import { createSermon, listSermons, type SermonFilters } from '@/lib/repositories/sermons'
import { sermonSchema } from '@/lib/validations/schemas'
import { sermonStatus, sermonType } from '@/lib/validations/schemas'

export const GET = route(async (userId, request) => {
  const params = new URL(request.url).searchParams
  const filters: SermonFilters = {
    folderId: params.get('pasta') === '' ? null : params.get('pasta') ?? undefined,
    status: (params.get('status') as SermonFilters['status']) || undefined,
    sermonType: (params.get('tipo') as SermonFilters['sermonType']) || undefined,
    bibleBook: params.get('livro') ?? undefined,
    favorite: params.get('favoritos') === '1',
    pinned: params.get('fixados') === '1',
    archived: params.get('arquivados') === '1' ? true : undefined,
    includeDeleted: params.get('lixeira') === '1',
    tagId: params.get('tag') ?? undefined,
    orderBy: (params.get('ordenar') as SermonFilters['orderBy']) || undefined,
    take: params.get('limite') ? Number(params.get('limite')) : undefined,
    skip: params.get('inicio') ? Number(params.get('inicio')) : undefined,
  }
  if (filters.status && !sermonStatus.safeParse(filters.status).success) delete filters.status
  if (filters.sermonType && !sermonType.safeParse(filters.sermonType).success) delete filters.sermonType
  return Response.json({ sermons: await listSermons(userId, filters) })
})

export const POST = route(async (userId, request) => {
  const body = await jsonBody(request)
  const sermon = await createSermon(userId, sermonSchema.parse(body))
  return Response.json({ sermon }, { status: 201 })
})
