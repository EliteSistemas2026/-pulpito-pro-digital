import { NextResponse, type NextRequest } from 'next/server'

/**
 * Inicializa o cookie CSRF do Auth.js já na primeira resposta HTML.
 *
 * Sem isso, requisições concorrentes a `/api/auth/session` (por exemplo, no
 * Strict Mode do React em desenvolvimento) podem gerar tokens CSRF distintos
 * antes de qualquer cookie existir, fazendo a última resposta sobrescrever o
 * cookie e invalidando o `signIn` seguinte (MissingCSRF).
 *
 * O token segue exatamente o formato do Auth.js: `<nonce>|<sha256(nonce + secret)>`,
 * HttpOnly, SameSite=Lax e prefixo __Host- em HTTPS.
 */
async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function proxy(request: NextRequest) {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!secret) return NextResponse.next()

  const secure = request.nextUrl.protocol === 'https:'
  const csrfName = `${secure ? '__Host-' : ''}authjs.csrf-token`
  if (request.cookies.has(csrfName)) return NextResponse.next()

  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  const hash = await sha256Hex(`${token}${secret}`)

  const response = NextResponse.next()
  response.cookies.set(csrfName, `${token}|${hash}`, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure,
  })
  return response
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico|webmanifest|json|js|txt)$).*)'],
}
