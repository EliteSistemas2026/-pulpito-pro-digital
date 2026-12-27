'use client'

import * as React from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Loader2, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { apiPost, ApiClientError } from '@/lib/client/api'

export default function RecoverPage() {
  const [email, setEmail] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const [sent, setSent] = React.useState(false)

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    try {
      await apiPost('/api/auth/recover', { email })
      setSent(true)
      toast.success('Instruções enviadas, se o e-mail estiver cadastrado.')
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível enviar o e-mail.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-foreground">Recuperar senha</h2>
        <p className="mt-1 text-sm text-muted-foreground">Enviaremos um link seguro para redefinir sua senha.</p>
      </div>
      {sent ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          Se o e-mail informado estiver cadastrado, você receberá as instruções em breve. Verifique também a caixa de spam.
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5"><Label htmlFor="email">E-mail cadastrado</Label><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Send className="h-4 w-4" /> Enviar link</>}
          </Button>
        </form>
      )}
      <p className="text-center text-sm text-muted-foreground"><Link href="/login" className="font-semibold text-navy hover:underline dark:text-gold">Voltar ao login</Link></p>
    </div>
  )
}
