import { route, jsonBody } from '@/lib/api-utils'
import { listCalendarEvents, createCalendarEvent } from '@/lib/repositories/life'
import { calendarEventSchema } from '@/lib/validations/schemas'

export const GET = route(async (userId, request) => {
  const params = new URL(request.url).searchParams
  const from = params.get('de')
  const to = params.get('ate')
  return Response.json({
    events: await listCalendarEvents(userId, {
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to + 'T23:59:59') : undefined,
    }),
  })
})

export const POST = route(async (userId, request) => {
  const input = calendarEventSchema.parse(await jsonBody(request))
  const event = await createCalendarEvent(userId, {
    title: input.title,
    startsAt: new Date(input.startsAt),
    endsAt: input.endsAt ? new Date(input.endsAt) : null,
    location: input.location ?? null,
    church: input.church ?? null,
    address: input.address ?? null,
    responsible: input.responsible ?? null,
    notes: input.notes ?? null,
    sermonId: input.sermonId ?? null,
    status: input.status,
    eventType: input.eventType,
  })
  return Response.json({ event }, { status: 201 })
})
