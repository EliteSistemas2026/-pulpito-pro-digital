import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import { publicRoute, jsonBody } from '@/lib/api-utils'
import { registerSchema } from '@/lib/validations/schemas'
import { createUser } from '@/lib/repositories/life'
import { createInitialFolderStructure } from '@/lib/repositories/folders'
import { AppError } from '@/lib/errors'
import { rateLimit, clientIp } from '@/lib/rate-limit'

export const POST = publicRoute(async (request) => {
  const limit = rateLimit(`register:${clientIp(request)}`, 5, 60 * 60 * 1000)
  if (!limit.allowed) throw new AppError('Muitas tentativas de cadastro. Aguarde e tente novamente.', 429, 'RATE_LIMIT')
  const input = registerSchema.parse(await jsonBody(request))
  const passwordHash = await bcrypt.hash(input.password, 12)
  const user = await createUser({
    name: input.name,
    email: input.email,
    passwordHash,
    ministerialName: input.ministerialName ?? null,
    church: input.church ?? null,
  })
  // Estrutura inicial opcional: criada apenas se o usuário solicitar no painel.
  void createInitialFolderStructure
  void crypto
  return Response.json({ id: user.id, name: user.name, email: user.email }, { status: 201 })
})
