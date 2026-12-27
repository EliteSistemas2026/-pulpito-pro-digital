'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { signIn } from 'next-auth/react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { apiPost, ApiClientError } from '@/lib/client/api'

export default function RegisterPage() {
  const router = useRouter()
  const [form, setForm] = React.useState({ name: '', email: '', password: '', church: '', ministerialName: '' })
  const [loading, setLoading] = React.useState(false)
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    try {
      await apiPost('/api/auth/register', form)
      const result = await signIn('credentials', { email: form.email, password: form.password, redirect: false })
      if (result?.error) {
        toast.success('Conta criada! Entre com seus dados.')
        router.push('/login')
        return
      }
      toast.success('Conta criada com sucesso!')
      router.push('/')
      router.refresh()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Não foi possível concluir o cadastro.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-foreground">Criar sua conta</h2>
        <p className="mt-1 text-sm text-muted-foreground">Comece a organizar seus sermões hoje.</p>
      </div>
      <form onSubmit={onSubmit} className="space-y-3.5">
        <div className="space-y-1.5"><Label htmlFor="name">Nome completo *</Label><Input id="name" required minLength={2} value={form.name} onChange={set('name')} placeholder="Seu nome" /></div>
        <div className="space-y-1.5"><Label htmlFor="email">E-mail *</Label><Input id="email" type="email" required value={form.email} onChange={set('email')} placeholder="voce@igreja.com" /></div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Senha *</Label>
          <Input id="password" type="password" required minLength={8} value={form.password} onChange={set('password')} placeholder="Mín. 8 caracteres, com letras e números" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="ministerialName">Nome ministerial</Label><Input id="ministerialName" value={form.ministerialName} onChange={set('ministerialName')} placeholder="Ex.: Pr. João" /></div>
          <div className="space-y-1.5"><Label htmlFor="church">Igreja</Label><Input id="church" value={form.church} onChange={set('church')} placeholder="Nome da igreja" /></div>
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Criar conta'}
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Já possui conta? <Link href="/login" className="font-semibold text-navy hover:underline dark:text-gold">Entrar</Link>
      </p>
    </div>
  )
}
