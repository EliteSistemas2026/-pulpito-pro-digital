import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { route, jsonBody } from '@/lib/api-utils'
import { findUserById, updateUser } from '@/lib/repositories/life'
import { AppError } from '@/lib/errors'

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'A nova senha deve ter pelo menos 8 caracteres.').regex(/[0-9]/, 'Inclua ao menos um número.'),
})

export const POST = route(async (userId, request) => {
  const { currentPassword, newPassword } = schema.parse(await jsonBody(request))
  const user = await findUserById(userId)
  if (!user || !user.passwordHash || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new AppError('A senha atual está incorreta.', 400, 'WRONG_PASSWORD')
  }
  await updateUser(userId, { passwordHash: await bcrypt.hash(newPassword, 12) })
  return Response.json({ message: 'Senha alterada com sucesso.' })
})
