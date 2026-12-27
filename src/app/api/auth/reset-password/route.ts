import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { publicRoute, jsonBody } from '@/lib/api-utils'
import { consumeVerificationToken, findUserByEmail, updateUser } from '@/lib/repositories/life'
import { AppError } from '@/lib/errors'

const schema = z.object({
  email: z.string().trim().toLowerCase().email(),
  token: z.string().min(16),
  password: z.string().min(8, 'A senha deve ter pelo menos 8 caracteres.').regex(/[0-9]/, 'Inclua ao menos um número.'),
})

export const POST = publicRoute(async (request) => {
  const { email, token, password } = schema.parse(await jsonBody(request))
  const valid = await consumeVerificationToken(email, token)
  if (!valid) throw new AppError('Link de recuperação inválido ou expirado. Solicite um novo.', 400, 'INVALID_TOKEN')
  const user = await findUserByEmail(email)
  if (!user) throw new AppError('Usuário não encontrado.', 404)
  await updateUser(user.id, { passwordHash: await bcrypt.hash(password, 12) })
  return Response.json({ message: 'Senha redefinida com sucesso. Você já pode entrar.' })
})
