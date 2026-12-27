export type SermonStatus =
  | 'RASCUNHO'
  | 'EM_ELABORACAO'
  | 'EM_REVISAO'
  | 'PRONTO'
  | 'MINISTRADO'
  | 'ARQUIVADO'

export type SermonType =
  | 'EXPOSITIVO'
  | 'TEMATICO'
  | 'TEXTUAL'
  | 'EVANGELISTICO'
  | 'DOUTRINARIO'
  | 'DEVOCIONAL'
  | 'ESTUDO_BIBLICO'
  | 'OUTROS'

export type DocumentKind = 'DOCX' | 'PDF' | 'IMAGEM' | 'OUTRO'
export type FavoriteKind = 'SERMON' | 'FOLDER' | 'VERSE' | 'DOCUMENT'
export type EventStatus = 'AGENDADO' | 'CONFIRMADO' | 'CANCELADO' | 'CONCLUIDO'
export type CalendarEventType =
  | 'CULTO'
  | 'PREGACAO'
  | 'CONFERENCIA'
  | 'CONGRESSO'
  | 'CAMPANHA'
  | 'EBD'
  | 'ESTUDO_BIBLICO'
  | 'COMPROMISSO'

export type SyncStatus = 'PENDENTE' | 'SINCRONIZADO' | 'CONFLITO' | 'ERRO'

export interface UserRecord {
  id: string
  name: string
  email: string
  emailVerified: Date | null
  image: string | null
  passwordHash: string | null
  ministerialName: string | null
  church: string | null
  avatarUrl: string | null
  failedLogins: number
  lockedUntil: Date | null
  createdAt: Date
  updatedAt: Date
}

export interface UserSettingsRecord {
  id: string
  userId: string
  theme: string
  defaultFontSize: number
  editorFont: string
  defaultPreachMinutes: number
  teleprompterSpeed: number
  autosaveDelayMs: number
  preferences: Record<string, unknown>
  lastBackupAt: Date | null
  storageUsedBytes: bigint | number
  storageQuotaBytes: bigint | number
  createdAt: Date
  updatedAt: Date
}

export interface FolderRecord {
  id: string
  userId: string
  parentId: string | null
  name: string
  color: string
  icon: string
  isFavorite: boolean
  sortOrder: number
  deletedAt: Date | null
  version: number
  createdAt: Date
  updatedAt: Date
}

export interface SermonRecord {
  id: string
  userId: string
  folderId: string | null
  title: string
  subtitle: string | null
  mainVerse: string | null
  additionalVerses: string[]
  theme: string | null
  bibleBook: string | null
  sermonType: SermonType
  category: string | null
  author: string | null
  content: Record<string, unknown>
  plainText: string
  notes: string | null
  estimatedMinutes: number
  status: SermonStatus
  isFavorite: boolean
  isPinned: boolean
  isArchived: boolean
  sourceDocumentId: string | null
  deletedAt: Date | null
  lastMinisteredAt: Date | null
  version: number
  createdAt: Date
  updatedAt: Date
}

export interface SermonVersionRecord {
  id: string
  sermonId: string
  userId: string
  versionNumber: number
  title: string
  content: Record<string, unknown>
  label: string | null
  note: string | null
  isPreserved: boolean
  createdAt: Date
}

export interface SermonTemplateRecord {
  id: string
  userId: string
  name: string
  description: string | null
  category: string | null
  content: Record<string, unknown>
  isDefault: boolean
  createdAt: Date
  updatedAt: Date
}

export interface DocumentRecord {
  id: string
  userId: string
  folderId: string | null
  name: string
  kind: DocumentKind
  mimeType: string
  sizeBytes: number
  storageKey: string
  originalStorageKey: string | null
  originalName: string | null
  pageCount: number | null
  currentPage: number
  content: Record<string, unknown> | null
  plainText: string | null
  isFavorite: boolean
  importWarnings: string[]
  deletedAt: Date | null
  version: number
  createdAt: Date
  updatedAt: Date
}

export interface DocumentAnnotationRecord {
  id: string
  documentId: string
  userId: string
  type: string
  page: number
  color: string
  text: string | null
  rects: unknown
  comment: string | null
  createdAt: Date
  updatedAt: Date
}

export interface TagRecord {
  id: string
  userId: string
  name: string
  color: string
  createdAt: Date
  updatedAt: Date
}

export interface SermonTagRecord {
  sermonId: string
  tagId: string
}

export interface FavoriteRecord {
  id: string
  userId: string
  kind: FavoriteKind
  targetId: string
  createdAt: Date
}

export interface PreachingHistoryRecord {
  id: string
  userId: string
  sermonId: string | null
  documentId: string | null
  title: string
  ministeredAt: Date
  church: string | null
  congregation: string | null
  city: string | null
  serviceType: string | null
  event: string | null
  plannedMinutes: number | null
  actualMinutes: number | null
  notes: string | null
  rating: number | null
  createdAt: Date
  updatedAt: Date
}

export interface PreachingSessionRecord {
  id: string
  userId: string
  sermonId: string | null
  documentId: string | null
  startedAt: Date
  endedAt: Date | null
  elapsedSeconds: number
  mode: string
  targetSeconds: number | null
  savedToHistory: boolean
  createdAt: Date
}

export interface CalendarEventRecord {
  id: string
  userId: string
  title: string
  startsAt: Date
  endsAt: Date | null
  location: string | null
  church: string | null
  address: string | null
  responsible: string | null
  notes: string | null
  sermonId: string | null
  status: EventStatus
  eventType: CalendarEventType
  createdAt: Date
  updatedAt: Date
}

export interface BibleBookmarkRecord {
  id: string
  userId: string
  reference: string
  book: string
  chapter: number
  verse: number
  translation: string
  createdAt: Date
}

export interface BibleNoteRecord {
  id: string
  userId: string
  reference: string
  content: string
  sermonId: string | null
  createdAt: Date
  updatedAt: Date
}

export interface ReadingProgressRecord {
  id: string
  userId: string
  targetType: string
  targetId: string
  progressPercent: number
  scrollTop: number
  pageNumber: number | null
  lastAccessedAt: Date
  updatedAt: Date
}

export interface SyncOperationRecord {
  id: string
  userId: string
  entityType: string
  entityId: string
  action: string
  payload: unknown
  baseVersion: number
  status: SyncStatus
  errorMessage: string | null
  createdAt: Date
  updatedAt: Date
}

export interface BackupRecord {
  id: string
  userId: string
  kind: string
  format: string
  itemCount: number
  sizeBytes: number
  storageKey: string | null
  checksum: string
  createdAt: Date
}

export interface AuditLogRecord {
  id: string
  userId: string | null
  action: string
  entityType: string | null
  entityId: string | null
  ip: string | null
  userAgent: string | null
  metadata: unknown
  createdAt: Date
}

export interface CollectionMap {
  users: UserRecord
  accounts: Record<string, unknown> & { id: string; userId: string }
  sessions: Record<string, unknown> & { id: string; userId: string; sessionToken: string; expires: Date }
  verification_tokens: Record<string, unknown> & { id: string; identifier: string; token: string; expires: Date }
  user_settings: UserSettingsRecord
  folders: FolderRecord
  sermons: SermonRecord
  sermon_versions: SermonVersionRecord
  sermon_templates: SermonTemplateRecord
  documents: DocumentRecord
  document_annotations: DocumentAnnotationRecord
  tags: TagRecord
  sermon_tags: SermonTagRecord & { id: string }
  favorites: FavoriteRecord
  preaching_history: PreachingHistoryRecord
  preaching_sessions: PreachingSessionRecord
  calendar_events: CalendarEventRecord
  bible_bookmarks: BibleBookmarkRecord
  bible_notes: BibleNoteRecord
  reading_progress: ReadingProgressRecord
  sync_operations: SyncOperationRecord
  backup_records: BackupRecord
  audit_logs: AuditLogRecord
}

export type CollectionName = keyof CollectionMap
