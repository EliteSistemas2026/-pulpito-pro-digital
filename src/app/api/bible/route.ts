import { route, jsonBody } from '@/lib/api-utils'
import { listBookmarks, toggleBookmark, listBibleNotes, saveBibleNote, deleteBibleNote } from '@/lib/repositories/life'
import { z } from 'zod'

const bookmarkSchema = z.object({
  action: z.literal('marcador'),
  reference: z.string().min(1).max(120),
  book: z.string().max(80),
  chapter: z.number().int().min(1),
  verse: z.number().int().min(1),
  translation: z.string().max(40).optional(),
})

const noteSchema = z.object({
  action: z.literal('nota'),
  reference: z.string().min(1).max(120),
  content: z.string().max(10000),
  sermonId: z.string().uuid().nullable().optional(),
})

export const GET = route(async (userId, request) => {
  const reference = new URL(request.url).searchParams.get('referencia') ?? undefined
  const [bookmarks, notes] = await Promise.all([
    listBookmarks(userId),
    listBibleNotes(userId, reference),
  ])
  return Response.json({ bookmarks, notes })
})

export const POST = route(async (userId, request) => {
  const body = await jsonBody(request)
  if (body.action === 'marcador') {
    const input = bookmarkSchema.parse(body)
    return Response.json(await toggleBookmark(userId, input))
  }
  if (body.action === 'nota') {
    const input = noteSchema.parse(body)
    return Response.json({ note: await saveBibleNote(userId, input) }, { status: 201 })
  }
  if (body.action === 'excluir-nota') {
    const id = z.string().uuid().parse(body.id)
    await deleteBibleNote(userId, id)
    return Response.json({ message: 'Nota removida.' })
  }
  if (body.action === 'excluir-marcador') {
    const id = z.string().uuid().parse(body.id)
    const { db } = await import('@/lib/repositories/core')
    await db().deleteMany('bible_bookmarks', { id, userId })
    return Response.json({ message: 'Marcador removido.' })
  }
  return Response.json({ error: 'Ação desconhecida.' }, { status: 400 })
})
