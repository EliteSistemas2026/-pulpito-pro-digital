import { z } from 'zod'

export const uuid = z.string().uuid('Identificador inválido.')

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome completo.').max(120),
  email: z.string().trim().toLowerCase().email('Informe um e-mail válido.'),
  password: z.string()
    .min(8, 'A senha deve ter pelo menos 8 caracteres.')
    .regex(/[a-zA-Z]/, 'A senha deve conter letras.')
    .regex(/[0-9]/, 'A senha deve conter números.'),
  ministerialName: z.string().trim().max(120).optional(),
  church: z.string().trim().max(120).optional(),
})

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe sua senha.'),
})

export const folderSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome da pasta.').max(120),
  parentId: uuid.nullable().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  icon: z.string().max(40).optional(),
  isFavorite: z.boolean().optional(),
})

export const sermonStatus = z.enum(['RASCUNHO', 'EM_ELABORACAO', 'EM_REVISAO', 'PRONTO', 'MINISTRADO', 'ARQUIVADO'])
export const sermonType = z.enum(['EXPOSITIVO', 'TEMATICO', 'TEXTUAL', 'EVANGELISTICO', 'DOUTRINARIO', 'DEVOCIONAL', 'ESTUDO_BIBLICO', 'OUTROS'])

export const sermonSchema = z.object({
  title: z.string().trim().max(200).optional(),
  subtitle: z.string().trim().max(240).nullable().optional(),
  mainVerse: z.string().trim().max(160).nullable().optional(),
  additionalVerses: z.array(z.string().max(160)).max(30).optional(),
  theme: z.string().trim().max(160).nullable().optional(),
  bibleBook: z.string().trim().max(80).nullable().optional(),
  sermonType: sermonType.optional(),
  category: z.string().trim().max(80).nullable().optional(),
  author: z.string().trim().max(120).nullable().optional(),
  content: z.record(z.string(), z.unknown()).optional(),
  notes: z.string().max(10000).nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(480).optional(),
  status: sermonStatus.optional(),
  folderId: uuid.nullable().optional(),
  isFavorite: z.boolean().optional(),
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  tags: z.array(z.string().max(40)).max(30).optional(),
  tagIds: z.array(uuid).max(30).optional(),
  sourceDocumentId: uuid.nullable().optional(),
  expectedVersion: z.number().int().optional(),
})

export const historySchema = z.object({
  sermonId: uuid.nullable().optional(),
  documentId: uuid.nullable().optional(),
  title: z.string().trim().min(1, 'Informe o título.').max(200),
  ministeredAt: z.string().datetime({ offset: true }).or(z.string().min(10)),
  church: z.string().trim().max(120).nullable().optional(),
  congregation: z.string().trim().max(120).nullable().optional(),
  city: z.string().trim().max(120).nullable().optional(),
  serviceType: z.string().trim().max(80).nullable().optional(),
  event: z.string().trim().max(120).nullable().optional(),
  plannedMinutes: z.number().int().min(0).max(600).nullable().optional(),
  actualMinutes: z.number().int().min(0).max(600).nullable().optional(),
  notes: z.string().max(10000).nullable().optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
})

export const calendarEventSchema = z.object({
  title: z.string().trim().min(1, 'Informe o título.').max(200),
  startsAt: z.string().min(10),
  endsAt: z.string().min(10).nullable().optional(),
  location: z.string().trim().max(160).nullable().optional(),
  church: z.string().trim().max(120).nullable().optional(),
  address: z.string().trim().max(250).nullable().optional(),
  responsible: z.string().trim().max(120).nullable().optional(),
  notes: z.string().max(5000).nullable().optional(),
  sermonId: uuid.nullable().optional(),
  status: z.enum(['AGENDADO', 'CONFIRMADO', 'CANCELADO', 'CONCLUIDO']).optional(),
  eventType: z.enum(['CULTO', 'PREGACAO', 'CONFERENCIA', 'CONGRESSO', 'CAMPANHA', 'EBD', 'ESTUDO_BIBLICO', 'COMPROMISSO']).optional(),
})

export const annotationSchema = z.object({
  type: z.enum(['HIGHLIGHT', 'NOTE', 'BOOKMARK', 'MARK']),
  page: z.number().int().min(1).default(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  text: z.string().max(4000).optional(),
  rects: z.unknown().optional(),
  comment: z.string().max(4000).optional(),
})

export const settingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).optional(),
  defaultFontSize: z.number().int().min(14).max(28).optional(),
  editorFont: z.string().max(60).optional(),
  defaultPreachMinutes: z.number().int().min(5).max(180).optional(),
  teleprompterSpeed: z.number().int().min(10).max(120).optional(),
  autosaveDelayMs: z.number().int().min(400).max(10000).optional(),
  preferences: z.record(z.string(), z.unknown()).optional(),
})

export function parseBody<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data)
  if (!result.success) throw result.error
  return result.data
}

export function zodMessage(error: unknown): string {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? 'Dados inválidos.'
  return 'Dados inválidos.'
}
