'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { apiPost, ApiClientError } from '@/lib/client/api'

export default function ResetPasswordPage() {
  const router = useRouter()
  const search = useSearchParams()
  const [password, setPassword] = React.useState('')
  const [confirm, setConfirm] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const email = search.get('email') ?? ''
  const token = search.get('token') ?? ''

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (password !== confirm) { toast.error('As senhas não coincidem.'); return }
    setLoading(true)
    try {
      await apiPost('/api/auth/reset-password', { email, token, password })
      toast.success('Senha redefinida. Faça login com a nova senha.')
      router.push('/login')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível redefinir a senha.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-foreground">Redefinir senha</h2>
        <p className="mt-1 text-sm text-muted-foreground">{email ? `Para ${email}` : 'Informe sua nova senha.'}</p>
      </div>
      {!token ? (
        <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">Link de recuperação ausente. Solicite um novo e-mail em <Link href="/recuperar-senha" className="underline">recuperar senha</Link>.</div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5"><Label htmlFor="password">Nova senha</Label><Input id="password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="confirm">Confirmar senha</Label><Input id="confirm" type="password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar nova senha'}
          </Button>
        </form>
      )}
    </div>
  )
}
