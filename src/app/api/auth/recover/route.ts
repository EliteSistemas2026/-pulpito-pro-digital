import crypto from 'node:crypto'
import { publicRoute, jsonBody } from '@/lib/api-utils'
import { z } from 'zod'
import { createVerificationToken, findUserByEmail } from '@/lib/repositories/life'
import { AppError } from '@/lib/errors'
import { rateLimit, clientIp } from '@/lib/rate-limit'

const schema = z.object({ email: z.string().trim().toLowerCase().email() })

export const POST = publicRoute(async (request) => {
  const limit = rateLimit(`recover:${clientIp(request)}`, 5, 15 * 60 * 1000)
  if (!limit.allowed) throw new AppError('Muitas solicitações. Aguarde e tente novamente.', 429, 'RATE_LIMIT')
  const { email } = schema.parse(await jsonBody(request))

  if (!process.env.RESEND_API_KEY) {
    throw new AppError(
      'O envio de e-mails de recuperação não está configurado neste servidor. Defina RESEND_API_KEY e EMAIL_FROM no .env. Estando logado, você pode alterar a senha diretamente em Configurações.',
      503,
      'EMAIL_NOT_CONFIGURED',
    )
  }

  const user = await findUserByEmail(email)
  if (user) {
    const token = crypto.randomBytes(32).toString('hex')
    const expires = new Date(Date.now() + 60 * 60 * 1000)
    await createVerificationToken(email, token, expires)
    const { Resend } = await import('resend')
    const resend = new Resend(process.env.RESEND_API_KEY)
    const url = `${process.env.APP_URL ?? ''}/redefinir-senha?token=${token}&email=${encodeURIComponent(email)}`
    await resend.emails.send({
      from: process.env.EMAIL_FROM ?? 'Púlpito Pro <onboarding@resend.dev>',
      to: [email],
      subject: 'Recuperação de senha — Púlpito Pro Digital',
      html: `<p>Olá, ${user.name}.</p><p>Recebemos uma solicitação para redefinir sua senha no Púlpito Pro Digital.</p><p><a href="${url}">Redefinir senha</a></p><p>O link expira em 1 hora. Se não solicitou, ignore este e-mail.</p>`,
    })
  }
  return Response.json({ message: 'Se o e-mail estiver cadastrado, enviaremos as instruções de recuperação.' })
})
