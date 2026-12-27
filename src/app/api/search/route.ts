import { route } from '@/lib/api-utils'
import { globalSearch } from '@/lib/repositories/life'

export const GET = route(async (userId, request) => {
  const params = new URL(request.url).searchParams
  const from = params.get('de')
  const to = params.get('ate')
  const results = await globalSearch(userId, params.get('q') ?? '', {
    status: params.get('status') ?? undefined,
    sermonType: params.get('tipo') ?? undefined,
    bibleBook: params.get('livro') ?? undefined,
    folderId: params.get('pasta') ?? undefined,
    tagId: params.get('tag') ?? undefined,
    type: (params.get('escopo') as 'TODOS' | 'SERMON' | 'DOCUMENT' | 'FOLDER') || undefined,
    dateFrom: from ? new Date(from) : undefined,
    dateTo: to ? new Date(to) : undefined,
  })
  return Response.json({ results })
})
