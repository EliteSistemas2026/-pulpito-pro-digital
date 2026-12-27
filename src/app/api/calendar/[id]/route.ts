import { route, jsonBody } from '@/lib/api-utils'
import { getCalendarEvent, updateCalendarEvent, deleteCalendarEvent } from '@/lib/repositories/life'
import { calendarEventSchema } from '@/lib/validations/schemas'

type Ctx = { params: Promise<{ id: string }> }

export const GET = route<Ctx>(async (userId, _request, context) => {
  const { id } = await context.params
  return Response.json({ event: await getCalendarEvent(userId, id) })
})

export const PATCH = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const input = calendarEventSchema.partial().parse(await jsonBody(request))
  const event = await updateCalendarEvent(userId, id, {
    ...input,
    startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
    endsAt: input.endsAt ? new Date(input.endsAt) : input.endsAt === null ? null : undefined,
  })
  return Response.json({ event })
})

export const DELETE = route<Ctx>(async (userId, _request, context) => {
  const { id } = await context.params
  await deleteCalendarEvent(userId, id)
  return Response.json({ message: 'Compromisso removido.' })
})
