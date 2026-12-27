import { route, jsonBody } from '@/lib/api-utils'
import { saveReadingProgress, listRecent } from '@/lib/repositories/life'
import { z } from 'zod'

const schema = z.object({
  targetType: z.enum(['SERMON', 'DOCUMENT']),
  targetId: z.string().uuid(),
  progressPercent: z.number().min(0).max(100).optional(),
  scrollTop: z.number().min(0).optional(),
  pageNumber: z.number().int().min(1).nullable().optional(),
})

export const GET = route(async (userId) => Response.json({ recent: await listRecent(userId, 12) }))

export const POST = route(async (userId, request) => {
  const input = schema.parse(await jsonBody(request))
  const progress = await saveReadingProgress(userId, { ...input, pageNumber: input.pageNumber ?? undefined })
  return Response.json({ progress })
})
