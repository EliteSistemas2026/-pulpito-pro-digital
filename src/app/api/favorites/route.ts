import { route, jsonBody } from '@/lib/api-utils'
import { toggleFavorite, listFavorites, type FavoriteKind } from '@/lib/repositories/life'
import { z } from 'zod'

const schema = z.object({
  kind: z.enum(['SERMON', 'FOLDER', 'VERSE', 'DOCUMENT']),
  targetId: z.string().min(1),
})

export const GET = route(async (userId, request) => {
  const kind = new URL(request.url).searchParams.get('tipo') as FavoriteKind | null
  return Response.json({ favorites: await listFavorites(userId, kind ?? undefined) })
})

export const POST = route(async (userId, request) => {
  const { kind, targetId } = schema.parse(await jsonBody(request))
  return Response.json(await toggleFavorite(userId, kind, targetId))
})
