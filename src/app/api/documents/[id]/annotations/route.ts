import { route, jsonBody } from '@/lib/api-utils'
import { listAnnotations, createAnnotation, deleteAnnotation } from '@/lib/repositories/documents'
import { annotationSchema } from '@/lib/validations/schemas'
import { z } from 'zod'

type Ctx = { params: Promise<{ id: string }> }

export const GET = route<Ctx>(async (userId, _request, context) => {
  const { id } = await context.params
  return Response.json({ annotations: await listAnnotations(userId, id) })
})

export const POST = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const input = annotationSchema.parse(await jsonBody(request))
  const annotation = await createAnnotation(userId, id, input)
  return Response.json({ annotation }, { status: 201 })
})

export const DELETE = route<Ctx>(async (userId, request, context) => {
  const { id } = await context.params
  const annotationId = z.string().uuid().parse(new URL(request.url).searchParams.get('id'))
  await deleteAnnotation(userId, id, annotationId)
  return Response.json({ message: 'Anotação removida.' })
})
