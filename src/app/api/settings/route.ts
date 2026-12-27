import { route, jsonBody } from '@/lib/api-utils'
import { getSettings, updateSettings, findUserById, updateUser } from '@/lib/repositories/life'
import { settingsSchema } from '@/lib/validations/schemas'
import { z } from 'zod'
import { googleAuthEnabled } from '@/lib/auth'

export const GET = route(async (userId) => {
  const [settings, user] = await Promise.all([getSettings(userId), findUserById(userId)])
  return Response.json({
    settings,
    user: user ? { name: user.name, email: user.email, ministerialName: user.ministerialName, church: user.church, image: user.image } : null,
    capabilities: { googleAuth: googleAuthEnabled, emailRecovery: Boolean(process.env.RESEND_API_KEY), blobStorage: Boolean(process.env.BLOB_READ_WRITE_TOKEN) },
  })
})

const patchSchema = settingsSchema.extend({
  name: z.string().trim().min(2).max(120).optional(),
  ministerialName: z.string().trim().max(120).nullable().optional(),
  church: z.string().trim().max(120).nullable().optional(),
})

export const PATCH = route(async (userId, request) => {
  const body = patchSchema.parse(await jsonBody(request))
  const { name, ministerialName, church, ...settingsInput } = body
  if (name !== undefined || ministerialName !== undefined || church !== undefined) {
    await updateUser(userId, {
      ...(name !== undefined ? { name } : {}),
      ...(ministerialName !== undefined ? { ministerialName } : {}),
      ...(church !== undefined ? { church } : {}),
    })
  }
  const settings = Object.keys(settingsInput).length
    ? await updateSettings(userId, settingsInput)
    : await getSettings(userId)
  return Response.json({ settings })
})
