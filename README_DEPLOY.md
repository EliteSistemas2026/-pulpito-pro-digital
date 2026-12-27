# Deployment Guide - Púlpito Pro Digital

## 1. GitHub

### Push para GitHub
```bash
# Inicializar git (se não estiver inicializado)
git init

# Add all files
git add .

# Commit
git commit -m "feat: initial commit - Púlpito Pro Digital"

# Add remote (substitua pelo seu repositório)
git remote add origin git@github.com:seu-usuario/pulpito-pro-digital.git

# Push
git push -u origin main
```

### .gitignore
Já criado em `.gitignore` - adiciona:
- `.data/` e `.pulpito.json` (dados locais)
- `test-results/` e `playwright-report/` (resultados de teste)
- `node_modules/`, `.next/`, `/dist`
- `.env*` (menos `.env.example`)

---

## 2. Neon (PostgreSQL)

### Passo a passo:

#### 2.1. Criar conta no Neon
1. Acesse https://neon.tech e crie uma conta gratuita
2. Crie um novo projeto (ex: `pulpito-pro`)
3. Anote o endpoint do projeto

#### 2.2. Obter string de conexão
No painel do Neon, clique em "Connect" e escolha:
- **Driver**: Prisma
- **Connection string format**: connection string

Copie a string que aparecerá, algo como:
```
postgresql://admin:password@ep-billowing-name-12345678.us-east-2.aws.neon.tech/neondb?sslmode=require
```

#### 2.3. Configurar variáveis de ambiente

No seu ambiente de hospedagem (Vercel/Netlify), adicione:

```
DATABASE_URL="postgresql://admin:password@ep-billowing-name-12345678.us-east-2.aws.neon.tech/neondb?sslmode=require"
```

**Importante para o prisma.yml ou next.config.js:**
- Remover a configuração de datasource do schema se já estiver lá (está nas linhas 5-9)
- O schema já vem com `provider = "postgresql"` e `url = env("DATABASE_URL")`

#### 2.3. Rodar migrations

```bash
# Gerar cliente Prisma
npx prisma generate

# Rodar migrations para criar tabelas
npx prisma migrate dev --name init

# Ou para produção
npx prisma migrate deploy
```

Isso criará todas as 24 tabelas no seu banco Neon.

#### 2.4. Atualizar código para usar Prisma em vez de LocalAdapter

O código atualmente tem um `LocalAdapter` em `src/lib/data/local-adapter.ts`. Para usar Neon:

1. **Remover ou comentar o uso do LocalAdapter** nas rotas API
2. **Usar o PrismaClient** diretamente ou pelos handlers existentes

Verifique `src/lib/auth.ts` e `src/app/api/auth/` - eles já usam PrismaAdapter implicitamente através do NextAuth. Confirme se as rotas API estão usando o Prisma corretamente.

---

## 3. Vercel

### 3.1. Configuração vercel.json

Crie um `vercel.json` na raiz:

```json
{
  "framework": "nextjs",
  "functions": {
    "api/**": {
      "maxDuration": 30
    }
  },
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        {
          "key": "X-Content-Type-Options",
          "value": "nosniff"
        },
        {
          "key": "X-Frame-Options",
          "value": "SAMEORIGIN"
        },
        {
          "key": "Referrer-Policy",
          "value": "strict-origin-when-cross-origin"
        }
      ]
    }
  ],
  "environment": {
    "NEXT_PUBLIC_APP_URL": "https://seu-app.vercel.app"
  }
}
```

### 3.2. Variáveis de Ambiente no Vercel

No painel do Vercel, vá em **Project Settings → Environment Variables** e adicione:

| Chave | Valor | Obrigatório |
|-------|-------|-------------|
| `DATABASE_URL` | Sua string Neon com sslmode=require | ✅ |
| `AUTH_SECRET` | Segredo para assinar JWT (gerar com `openssl rand -hex 32`) | ✅ |
| `NEXTAUTH_URL` | `https://seu-app.vercel.app` | ✅ |
| `NEXTAUTH_SECRET` | Mesmo valor de AUTH_SECRET ou separado | ✅ |
| `AUTH_GOOGLE_ID` | (Opcional) ID do Google OAuth | ❌ |
| `AUTH_GOOGLE_SECRET` | (Opcional) Secret do Google OAuth | ❌ |
| `DATA_DRIVER` | `local` (padrão) ou `prisma` | ❌ |
| `NODE_ENV` | `production` | ❌ |

### 3.3. Deploy

```bash
# Instalar CLI da Vercel (se não tiver)
npm i -g vercel

# Login
vercel login

# Deploy
vercel

# Ou conectar o repositório GitHub ao Vercel automaticamente
```

### 3.4. Post-deploy checklist

Após o deploy, verifique:

1. **Health check**: Acesse `https://seu-app.vercel.app/api/health` (se criar esse endpoint)
2. **Auth test**: Tente cadastrar um novo usuário
3. **Dashboard**: Login e garantir que o painel carrega
4. **Modo Púlpito**: Testar o timer e teleprompter
5. **Offline**: Verificar se os sermões cacheiam corretamente

---

## 4. Migração de Dados (Local → Neon)

Se você já tem dados no `.data/pulpito.json` e quer migrar para Neon:

1. **Exportar dados locais**:
   ```bash
   # O .data/pulpito.json já tem o formato JSON
   # Pode ser lido manualmente ou via API
   ```

2. **Usar Prisma Seed (opcional)**:
   - Criar um arquivo `prisma/seed.ts` para popular dados iniciais
   - Ou usar o `prisma migrate` para criar tabelas vazias e popular via app

3. **Roda da aplicação**:
   - Na primeira vez com Neon, o app criará as tabelas automaticamente via `prisma migrate`
   - Os primeiros usuários serão criados pelo fluxo de cadastro (auth.spec.ts)

---

## 5. Resumo dos Arquivos Modificados/Adicionados

✅ `.gitignore` - criado
✅ `prisma/schema.prisma` - já tinha 24 entidades para PostgreSQL
⏳ `vercel.json` - criar para Vercel
⏳ Variáveis de ambiente no Vercel/Netlify
⏳ `prisma migrate deploy` - rodar após configurar DATABASE_URL
⏳ Testes E2E com dados reais (não mais `.data/pulpito.json`)

---

## 6. Comandos Úteis

```bash
# Gerar cliente Prisma
npx prisma generate

# Ver status das migrations
npx prisma migrate status

# Criar nova migration
npx prisma migrate make nome-da-migration

# Rodar migrations pendentes
npx prisma migrate dev --name description

# Pour production
npx prisma migrate deploy

# Resetar banco (cuidado! apaga dados)
npx prisma migrate reset
```