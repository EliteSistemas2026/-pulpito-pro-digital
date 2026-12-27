import { describe, expect, it } from 'vitest'
import {
  folderSchema, historySchema, loginSchema, registerSchema, sermonSchema, settingsSchema,
} from '@/lib/validations/schemas'

describe('Validação Zod', () => {
  it('exige nome, e-mail válido e senha forte no cadastro', () => {
    expect(registerSchema.safeParse({ name: 'Pr. João', email: ' Joao@Igreja.Org ', password: 'senha123' }).success).toBe(true)
    expect(registerSchema.safeParse({ name: 'A', email: 'a@b.com', password: 'senha123' }).success).toBe(false)
    expect(registerSchema.safeParse({ name: 'João', email: 'invalido', password: 'senha123' }).success).toBe(false)
    expect(registerSchema.safeParse({ name: 'João', email: 'a@b.com', password: 'apenasletras' }).success).toBe(false)
  })

  it('normaliza e-mail no login', () => {
    const parsed = loginSchema.parse({ email: '  Usuario@Exemplo.COM ', password: '123' })
    expect(parsed.email).toBe('usuario@exemplo.com')
  })

  it('valida pastas, sermões, histórico e configurações', () => {
    expect(folderSchema.safeParse({ name: 'Sermões', color: '#C9A227' }).success).toBe(true)
    expect(folderSchema.safeParse({ name: 'Sermões', color: 'azul' }).success).toBe(false)
    expect(sermonSchema.safeParse({ title: 'Mensagem', status: 'PRONTO', estimatedMinutes: 35 }).success).toBe(true)
    expect(sermonSchema.safeParse({ title: 'Mensagem', status: 'INVALIDO' }).success).toBe(false)
    expect(historySchema.safeParse({ title: 'Culto', ministeredAt: new Date().toISOString() }).success).toBe(true)
    expect(settingsSchema.safeParse({ theme: 'dark', defaultFontSize: 18 }).success).toBe(true)
    expect(settingsSchema.safeParse({ defaultFontSize: 99 }).success).toBe(false)
  })
})
