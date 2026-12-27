import { route, jsonBody } from '@/lib/api-utils'
import { createHistory, listHistory, historyStats } from '@/lib/repositories/life'
import { historySchema } from '@/lib/validations/schemas'

export const GET = route(async (userId, request) => {
  const params = new URL(request.url).searchParams
  const from = params.get('de')
  const to = params.get('ate')
  const [history, stats] = await Promise.all([
    listHistory(userId, {
      sermonId: params.get('sermao') ?? undefined,
      church: params.get('igreja') ?? undefined,
      city: params.get('cidade') ?? undefined,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to + 'T23:59:59') : undefined,
    }),
    historyStats(userId),
  ])
  return Response.json({ history, stats })
})

export const POST = route(async (userId, request) => {
  const input = historySchema.parse(await jsonBody(request))
  const record = await createHistory(userId, {
    sermonId: input.sermonId ?? null,
    documentId: input.documentId ?? null,
    title: input.title,
    ministeredAt: new Date(input.ministeredAt),
    church: input.church ?? null,
    congregation: input.congregation ?? null,
    city: input.city ?? null,
    serviceType: input.serviceType ?? null,
    event: input.event ?? null,
    plannedMinutes: input.plannedMinutes ?? null,
    actualMinutes: input.actualMinutes ?? null,
    notes: input.notes ?? null,
    rating: input.rating ?? null,
  })
  return Response.json({ history: record }, { status: 201 })
})
