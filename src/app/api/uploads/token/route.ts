import { route, jsonBody } from '@/lib/api-utils'
import { handleDirectUpload } from '@/lib/storage'

/** Endpoint usado pelo @vercel/blob/client para autorizar uploads diretos privados. */
export const POST = route(async (userId, request) => {
  const result = await handleDirectUpload(userId, request, await jsonBody(request))
  return Response.json(result)
})
