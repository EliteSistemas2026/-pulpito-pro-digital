import { route } from '@/lib/api-utils'
import { listBackupRecords } from '@/lib/repositories/life'

export const GET = route(async (userId) => Response.json({ backups: await listBackupRecords(userId) }))
