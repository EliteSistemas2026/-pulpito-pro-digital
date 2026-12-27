import { route } from '@/lib/api-utils'
import { deleteTag } from '@/lib/repositories/sermons'

type Ctx = { params: Promise<{ id: string }> }

export const DELETE = route<Ctx>(async (userId, _request, context) => {
  const { id } = await context.params
  await deleteTag(userId, id)
  return Response.json({ message: 'Tag removida.' })
})
