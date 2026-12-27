import { requireUserId } from '@/lib/auth-guards'
import { handleApiError } from '@/lib/errors'

export function route<T = unknown>(
  handler: (userId: string, request: Request, context: T) => Promise<Response>,
) {
  return async (request: Request, context: T): Promise<Response> => {
    try {
      const userId = await requireUserId()
      return await handler(userId, request, context)
    } catch (error) {
      return handleApiError(error)
    }
  }
}

export function publicRoute(handler: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    try {
      return await handler(request)
    } catch (error) {
      return handleApiError(error)
    }
  }
}

export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json()
    if (!body || typeof body !== 'object' || Array.isArray(body)) return {}
    return body as Record<string, unknown>
  } catch {
    return {}
  }
}

export function downloadResponse(blob: Blob, filename: string): Response {
  return new Response(blob, {
    headers: {
      'Content-Type': blob.type || 'application/octet-stream',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'private, no-store',
    },
  })
}
