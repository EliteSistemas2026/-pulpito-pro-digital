import { route } from '@/lib/api-utils'
import { getLibraryExport, createBackupRecord, listBackupRecords } from '@/lib/repositories/life'
import { downloadResponse } from '@/lib/api-utils'
import JSZip from 'jszip'
import crypto from 'node:crypto'

export const GET = route(async (userId, request) => {
  const format = new URL(request.url).searchParams.get('formato') === 'zip' ? 'zip' : 'json'
  const data = await getLibraryExport(userId)
  const json = JSON.stringify(data, null, 2)
  const checksum = crypto.createHash('sha256').update(json).digest('hex')
  const stamp = new Date().toISOString().slice(0, 10)
  let body: Blob
  let filename: string
  if (format === 'zip') {
    const zip = new JSZip()
    zip.file('pulpito-pro-backup.json', json)
    zip.file('LEIA-ME.txt', 'Backup do Púlpito Pro Digital.\nImporte este arquivo ou o JSON interno em Configurações > Backup.\n')
    body = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
    filename = `pulpito-pro-backup-${stamp}.zip`
  } else {
    body = new Blob([json], { type: 'application/json;charset=utf-8' })
    filename = `pulpito-pro-backup-${stamp}.json`
  }
  await createBackupRecord(userId, {
    kind: 'COMPLETO', format: format.toUpperCase(), itemCount: (data.sermons?.length ?? 0) + (data.documents?.length ?? 0),
    sizeBytes: body.size, checksum,
  })
  return downloadResponse(body, filename)
})

export const POST = route(async (userId) => Response.json({ backups: await listBackupRecords(userId) }))
