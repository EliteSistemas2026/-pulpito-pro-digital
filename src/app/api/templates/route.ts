import { route, jsonBody } from '@/lib/api-utils'
import { listTemplates, createTemplate } from '@/lib/repositories/sermons'
import { z } from 'zod'

const schema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do modelo.').max(120),
  description: z.string().max(500).nullable().optional(),
  category: z.string().max(80).nullable().optional(),
  content: z.record(z.string(), z.unknown()),
  isDefault: z.boolean().optional(),
})

export const GET = route(async (userId) => Response.json({ templates: await listTemplates(userId) }))

export const POST = route(async (userId, request) => {
  const input = schema.parse(await jsonBody(request))
  const template = await createTemplate(userId, {
    ...input,
    description: input.description ?? undefined,
    category: input.category ?? undefined,
  })
  return Response.json({ template }, { status: 201 })
})
