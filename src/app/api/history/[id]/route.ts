import { route } from '@/lib/api-utils'
import { deleteHistory } from '@/lib/repositories/life'

type Ctx = { params: Promise<{ id: string }> }

export const DELETE = route<Ctx>(async (userId, _request, context) => {
  const { id } = await context.params
  await deleteHistory(userId, id)
  return Response.json({ message: 'Registro de ministração removido.' })
})
