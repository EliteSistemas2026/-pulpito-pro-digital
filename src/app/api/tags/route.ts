import { route, jsonBody } from '@/lib/api-utils'
import { listTags, createTag } from '@/lib/repositories/sermons'
import { z } from 'zod'

const schema = z.object({
  name: z.string().trim().min(1, 'Informe o nome da tag.').max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
})

export const GET = route(async (userId) => Response.json({ tags: await listTags(userId) }))
export const POST = route(async (userId, request) => {
  const { name, color } = schema.parse(await jsonBody(request))
  return Response.json({ tag: await createTag(userId, name, color) }, { status: 201 })
})
