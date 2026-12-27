'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { signIn } from 'next-auth/react'
import { toast } from 'sonner'
import { ArrowRight, Loader2, Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { apiPost, ApiClientError } from '@/lib/client/api'

export default function LoginPage() {
  const router = useRouter()
  const search = useSearchParams()
  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const [googleEnabled, setGoogleEnabled] = React.useState(false)

  React.useEffect(() => {
    const erro = search.get('erro')
    if (erro) toast.error('Não foi possível entrar com Google. Verifique a conta e tente novamente.')
  }, [search])

  React.useEffect(() => {
    // Verifica se o provedor Google está habilitado no servidor sem expor segredos.
    fetch('/api/auth/providers').then((r) => r.json()).then((p) => setGoogleEnabled(Boolean(p?.google))).catch(() => undefined)
  }, [])

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    try {
      const result = await signIn('credentials', { email, password, redirect: false })
      if (result?.error) {
        toast.error('E-mail ou senha incorretos, ou conta temporariamente bloqueada.')
        return
      }
      toast.success('Bem-vindo de volta!')
      router.push('/')
      router.refresh()
    } finally {
      setLoading(false)
    }
  }

  const recover = async () => {
    if (!email.trim()) { toast.error('Informe seu e-mail acima para recuperar a senha.'); return }
    try {
      await apiPost('/api/auth/recover', { email })
      toast.success('Instruções enviadas para o seu e-mail.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível solicitar a recuperação.')
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-foreground">Entrar na sua conta</h2>
        <p className="mt-1 text-sm text-muted-foreground">Acesse sua biblioteca ministerial privada.</p>
      </div>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@igreja.com" />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Senha</Label>
            <button type="button" onClick={recover} className="text-xs font-medium text-gold hover:underline">Esqueceu a senha?</button>
          </div>
          <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Mail className="h-4 w-4" /> Entrar</>}
        </Button>
      </form>
      {googleEnabled && (
        <>
          <div className="relative flex items-center gap-3 text-xs text-muted-foreground">
            <div className="h-px flex-1 bg-border" /><span>ou</span><div className="h-px flex-1 bg-border" />
          </div>
          <Button variant="outline" className="w-full" onClick={() => signIn('google', { callbackUrl: '/' })}>
            Continuar com Google
          </Button>
        </>
      )}
      <p className="text-center text-sm text-muted-foreground">
        Ainda não tem conta?{' '}
        <Link href="/cadastro" className="inline-flex items-center gap-1 font-semibold text-navy hover:underline dark:text-gold">
          Criar conta <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </p>
    </div>
  )
}
