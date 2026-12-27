# Andamento Atual - Púlpito Pro Digital

## Status dos Testes E2E
- **2 de 3 testes passando**
- 1 falhando: `auth.spec.ts` - cadastro não redireciona

## Erro Detectado
```
Expected pattern: /\/$/
Received string: "http://localhost:3100/cadastro"
```

## Problema Raiz (CSRF)
O `MissingCSRF` error ocorre porque:
1. O `proxy.ts` deveria setar o cookie CSRF na primeira resposta HTML
2. Com o React Strict Mode, requisições concorrentes a `/api/auth/session` geram tokens CSRF distintos antes que o cookie existia
3. O último response sobrescreve o cookie, invalidando o `signIn` seguinte

## Próximos Passos

### 1. Verificar configuração do proxy.ts
- Confirmar se `next.config.mjs`/configuração do Next.js 16 está usando o proxy
- O arquivo `src/proxy.ts` existe e tem a lógica correta

### 2. Verificar fluxo de registro
No `src/app/(auth)/cadastro/page.tsx`:
- Após `apiPost('/api/auth/register')`, chama `signIn('credentials', ...)`
- Se o CSRF cookie não estiver setado, o signIn falha
- Solução: garantir que o proxy.seta o cookie antes do signIn

### 3. Tarefas pendentes (do resumo)
- [ ] Resolver problema de CSRF nos testes E2E
- [x] Corrigido bug `findReferencesInText` com lookahead
- [x] Corrigido `restoreLibrary` para aceitar camelCase/snake_case
- [x] Navegação pós-autenticação atualizada para `window.location.assign()`
- [x] Arquivo `src/proxy.ts` criado
- [ ] Atualizar `.gitignore` adicionando `.data/`, `test-results/`, `playwright-report/`
- [ ] Escrever `README.md` completo
- [ ] Atualizar `TASKS.md` com etapas concluídas
- [ ] Rodar verificações finais: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`

## Próxima Ação Recomendada
1. Iniciar o servidor de desenvolvimento: `npm run dev -- -p 3100`
2. Rodar os testes E2E para confirmar o erro
3. Aplicar o proxy.ts corretamente na configuração do Next.js
4. Verificar se o cookie CSRF está sendo setado antes do signIn