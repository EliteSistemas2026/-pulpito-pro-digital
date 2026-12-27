import { route, jsonBody } from '@/lib/api-utils'
import { createPreachingSession, finishPreachingSession } from '@/lib/repositories/life'
import { z } from 'zod'

const startSchema = z.object({
  sermonId: z.string().uuid().nullable().optional(),
  documentId: z.string().uuid().nullable().optional(),
  mode: z.string().max(40).optional(),
  targetSeconds: z.number().int().min(0).nullable().optional(),
})

const finishSchema = z.object({
  sessionId: z.string().uuid(),
  elapsedSeconds: z.number().int().min(0),
  savedToHistory: z.boolean().optional(),
})

export const POST = route(async (userId, request) => {
  const body = await jsonBody(request)
  if (body.action === 'finalizar') {
    const { sessionId, elapsedSeconds, savedToHistory } = finishSchema.parse(body)
    return Response.json({ session: await finishPreachingSession(userId, sessionId, elapsedSeconds, Boolean(savedToHistory)) })
  }
  return Response.json({ session: await createPreachingSession(userId, startSchema.parse(body)) }, { status: 201 })
})
