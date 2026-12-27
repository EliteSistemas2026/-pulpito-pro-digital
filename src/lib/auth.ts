import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import Google from 'next-auth/providers/google'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { findUserById, findUserByEmail, recordFailedLogin } from '@/lib/repositories/life'
import { rateLimit } from '@/lib/rate-limit'

const credentialsSchema = z.object({
  email: z.string().email('Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe sua senha.'),
})

const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET)

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: 'jwt', maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: '/login' },
  providers: [
    Credentials({
      name: 'E-mail e senha',
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw)
        if (!parsed.success) return null
        const { email, password } = parsed.data
        const limit = rateLimit(`login:${email.toLowerCase()}`, 10, 15 * 60 * 1000)
        if (!limit.allowed) return null

        const user = await findUserByEmail(email)
        if (!user || !user.passwordHash) return null
        if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) return null

        const valid = await bcrypt.compare(password, user.passwordHash)
        if (!valid) {
          const attempts = user.failedLogins + 1
          const shouldLock = attempts >= 5
          await recordFailedLogin(user.id, shouldLock ? new Date(Date.now() + 15 * 60 * 1000) : null)
          return null
        }
        await recordFailedLogin(user.id, null)
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.avatarUrl ?? user.image,
        }
      },
    }),
    ...(googleEnabled ? [Google({
      clientId: process.env.AUTH_GOOGLE_ID!,
      clientSecret: process.env.AUTH_GOOGLE_SECRET!,
      allowDangerousEmailAccountLinking: false,
    })] : []),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) token.userId = user.id
      if (trigger === 'update' && session?.name) token.name = session.name
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.userId ?? token.sub ?? '')
      }
      return session
    },
    async signIn({ account, profile }) {
      if (account?.provider === 'google') {
        if (!profile?.email_verified) return '/login?erro=conta-nao-verificada'
        // Cria usuário local no primeiro login Google (isolamento total por usuário).
        const existing = await findUserByEmail(profile.email ?? '')
        if (!existing) {
          const { createUser } = await import('@/lib/repositories/life')
          await createUser({
            name: profile.name ?? 'Usuário',
            email: profile.email ?? '',
            passwordHash: '',
            image: profile.picture ?? null,
          })
        }
      }
      return true
    },
  },
})

export const googleAuthEnabled = googleEnabled

export async function currentUserId(): Promise<string | null> {
  const session = await auth()
  const id = session?.user?.id
  if (!id) return null
  const user = await findUserById(id)
  return user ? id : null
}
