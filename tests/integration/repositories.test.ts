import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

let tmpDir = ''
let originalCwd = ''
let userA = ''
let userB = ''

type Sermons = typeof import('@/lib/repositories/sermons')
type Folders = typeof import('@/lib/repositories/folders')
type Life = typeof import('@/lib/repositories/life')
type Documents = typeof import('@/lib/repositories/documents')
type Errors = typeof import('@/lib/errors')

let S: Sermons
let F: Folders
let L: Life
let D: Documents
let E: Errors

beforeAll(async () => {
  originalCwd = process.cwd()
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulpito-test-'))
  process.env.DATA_DRIVER = 'local'
  delete process.env.DATABASE_URL
  process.chdir(tmpDir)

  S = await import('@/lib/repositories/sermons')
  F = await import('@/lib/repositories/folders')
  L = await import('@/lib/repositories/life')
  D = await import('@/lib/repositories/documents')
  E = await import('@/lib/errors')

  const a = await L.createUser({ name: 'Pastor A', email: 'a@teste.com', passwordHash: 'hash-a' })
  const b = await L.createUser({ name: 'Pastor B', email: 'b@teste.com', passwordHash: 'hash-b' })
  userA = a.id
  userB = b.id
})

afterAll(() => {
  process.chdir(originalCwd)
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

describe('Repositórios — isolamento e integridade', () => {
  it('isolates usuários e impede acesso a registros de outro usuário', async () => {
    const folder = await F.createFolder(userA, { name: 'Pastor A' })
    const sermon = await S.createSermon(userA, { title: 'Mensagem privada', folderId: folder.id })
    const doc = await D.createDocument(userA, { name: 'Notas.pdf', kind: 'PDF', sizeBytes: 100, mimeType: 'application/pdf', storageKey: 'k' })

    expect(await S.listSermons(userB)).toHaveLength(0)
    expect(await F.listFolders(userB)).toHaveLength(0)
    expect(await D.listDocuments(userB)).toHaveLength(0)
    await expect(S.getSermon(userB, sermon.id)).rejects.toBeInstanceOf(E.NotFoundError)
    await expect(F.getFolder(userB, folder.id)).rejects.toBeInstanceOf(E.NotFoundError)
    await expect(D.getDocument(userB, doc.id)).rejects.toBeInstanceOf(E.NotFoundError)
    await expect(S.updateSermon(userB, sermon.id, { title: 'Invadido' })).rejects.toBeInstanceOf(E.NotFoundError)
    await expect(S.createSermon(userB, { title: 'Filho alheio', folderId: folder.id })).rejects.toBeInstanceOf(E.NotFoundError)
    await expect(L.globalSearch(userB, 'privada')).resolves.toHaveLength(0)
  })

  it('impede pastas circulares e valida breadcrumbs', async () => {
    const root = await F.createFolder(userA, { name: 'Raiz' })
    const child = await F.createFolder(userA, { name: 'Filha', parentId: root.id })
    const grand = await F.createFolder(userA, { name: 'Neta', parentId: child.id })

    expect((await F.getFolderBreadcrumbs(userA, grand.id)).map((f) => f.name)).toEqual(['Raiz', 'Filha', 'Neta'])
    await expect(F.updateFolder(userA, root.id, { parentId: child.id })).rejects.toMatchObject({ code: 'CIRCULAR_FOLDER' })
    await expect(F.updateFolder(userA, root.id, { parentId: root.id })).rejects.toBeInstanceOf(E.AppError)
    expect((await F.getFolder(userA, root.id)).parentId).toBeNull()
  })

  it('controla versionamento otimista e conflitos', async () => {
    const sermon = await S.createSermon(userA, { title: 'Versão 1' })
    const updated = await S.updateSermon(userA, sermon.id, { title: 'Versão 2', expectedVersion: 1 })
    expect(updated.version).toBe(2)
    await expect(S.updateSermon(userA, sermon.id, { title: 'Conflito', expectedVersion: 1 })).rejects.toBeInstanceOf(E.ConflictError)
    expect((await S.getSermon(userA, sermon.id)).title).toBe('Versão 2')
  })

  it('busca sem acentos e por palavras do conteúdo', async () => {
    await S.createSermon(userA, {
      title: 'A graça e a misericórdia',
      mainVerse: 'Salmos 23.1',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'O Senhor é o meu pastor, nada me faltará.' }] }],
      },
    })
    const byAccent = await L.globalSearch(userA, 'graca')
    const byContent = await L.globalSearch(userA, 'pastor')
    const byVerse = await L.globalSearch(userA, 'salmos')
    expect(byAccent.some((r) => r.title === 'A graça e a misericórdia')).toBe(true)
    expect(byContent.some((r) => r.title === 'A graça e a misericórdia')).toBe(true)
    expect(byVerse.some((r) => r.title === 'A graça e a misericórdia')).toBe(true)
  })

  it('favorita, etiqueta, arquiva e move sermões', async () => {
    const folder = await F.createFolder(userA, { name: 'Estudos' })
    const sermon = await S.createSermon(userA, { title: 'Etiquetado', tags: ['evangelho', 'graça'] })
    const updated = await S.updateSermon(userA, sermon.id, { folderId: folder.id, isFavorite: true, isPinned: true })
    expect(updated.folderId).toBe(folder.id)
    expect(await L.toggleFavorite(userA, 'SERMON', sermon.id)).toEqual({ favorite: true })
    expect(await L.toggleFavorite(userA, 'SERMON', sermon.id)).toEqual({ favorite: false })
    expect(await L.listFavorites(userA, 'SERMON')).toHaveLength(0)
    expect((await S.getSermonWithTags(userA, sermon.id)).tags.map((t) => t.name).sort()).toEqual(['evangelho', 'graça'])
  })

  it('gerencia lixeira, restauração e exclusão definitiva', async () => {
    const sermon = await S.createSermon(userA, { title: 'Descartável' })
    await S.softDeleteSermon(userA, sermon.id)
    expect((await L.listTrash(userA)).some((i) => i.id === sermon.id)).toBe(true)
    expect(await S.listSermons(userA)).not.toContainEqual(expect.objectContaining({ id: sermon.id }))

    await S.restoreSermon(userA, sermon.id)
    expect((await S.getSermon(userA, sermon.id)).deletedAt).toBeNull()

    await S.softDeleteSermon(userA, sermon.id)
    await S.permanentDeleteSermon(userA, sermon.id)
    await expect(S.getSermon(userA, sermon.id)).rejects.toBeInstanceOf(E.NotFoundError)
  })

  it('registra histórico, sessões, agenda, marcadores e notas bíblicas', async () => {
    const sermon = await S.createSermon(userA, { title: 'Pregado' })
    const history = await L.createHistory(userA, {
      sermonId: sermon.id,
      documentId: null,
      title: 'Pregado',
      ministeredAt: new Date('2026-01-10T10:00:00Z'),
      church: 'Igreja Central',
      congregation: null,
      city: 'São Paulo',
      serviceType: 'Culto dominical',
      event: null,
      plannedMinutes: 40,
      actualMinutes: 38,
      notes: null,
      rating: 5,
    })
    expect(history.id).toBeTruthy()
    expect((await L.historyStats(userA)).totalMinutes).toBe(38)
    expect((await S.getSermon(userA, sermon.id)).status).toBe('MINISTRADO')

    const session = await L.createPreachingSession(userA, { sermonId: sermon.id, mode: 'CRONOMETRO', targetSeconds: 2400 })
    expect((await L.finishPreachingSession(userA, session.id, 2280, true)).elapsedSeconds).toBe(2280)

    const event = await L.createCalendarEvent(userA, { title: 'Culto de domingo', startsAt: new Date('2026-02-01T09:00:00Z'), sermonId: sermon.id })
    expect((await L.listCalendarEvents(userA, { from: new Date('2026-01-01'), to: new Date('2026-03-01') })).some((e) => e.id === event.id)).toBe(true)

    expect(await L.toggleBookmark(userA, { reference: 'João 3.16', book: 'João', chapter: 3, verse: 16 })).toEqual({ bookmarked: true })
    expect(await L.listBookmarks(userA)).toHaveLength(1)
    expect(await L.toggleBookmark(userA, { reference: 'João 3.16', book: 'João', chapter: 3, verse: 16 })).toEqual({ bookmarked: false })

    const note = await L.saveBibleNote(userA, { reference: 'João 3.16', content: 'Amor de Deus', sermonId: sermon.id })
    expect((await L.listBibleNotes(userA, 'João 3.16'))[0].id).toBe(note.id)
    await L.deleteBibleNote(userA, note.id)
    expect(await L.listBibleNotes(userA)).toHaveLength(0)
  })

  it('exporta e restaura a biblioteca sem misturar usuários', async () => {
    const exportA = await L.getLibraryExport(userA)
    expect(exportA.sermons.length).toBeGreaterThan(0)
    expect(exportA.sermons.every((s: { userId: string }) => s.userId === userA)).toBe(true)

    const sermon = await S.createSermon(userB, { title: 'Antes da restauração' })
    await S.softDeleteSermon(userB, sermon.id)
    const result = await L.restoreLibrary(userB, exportA)
    expect(result.restored.sermons).toBeGreaterThan(0)
    const listB = await S.listSermons(userB)
    expect(listB.some((s) => s.title === 'Pregado')).toBe(true)
    expect(listB.every((s) => s.userId === userB)).toBe(true)
  })
})
