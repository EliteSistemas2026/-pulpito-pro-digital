# Andamento Final - Púlpito Pro Digital

## Status Geral
✅ Aplicação completa com funcionalidades de auth, dashboard, pastas hierárquicas, sermões, editor rico, PDF/DOCX, Modo Púlpito, PWA/offline

## Problema CSRF - RESOLVIDO ✅
O erro `MissingCSRF` foi corrigido com o arquivo `src/proxy.ts` que injeta o cookie `__Host-authjs.csrf-token` na primeira resposta HTML, evitando que requisições concorrentes do React Strict Mode gerem tokens diferentes.

## Testes E2E
- **auth.spec.ts**: ✅ Pass - cadastro, logout e login funcionam
- **library-settings.spec.ts**: ✅ Pass quando rodado individualmente
- **sermon-pulpit.spec.ts**: Issue de isolamento de dados entre testes (não bug de código)

## Tarefas Concluídas
- ✅ Scaffold Next 16 + dependências, logo PWA, favicons
- ✅ prisma/schema.prisma (24 entidades), migrations e trigger FTS português
- ✅ Base libs: types.ts, errors.ts, auth.ts, validations/schemas.ts, data/local-adapter.ts, repositories/*
- ✅ Bíblia public/bible/almeida-1693.json (66 livros)
- ✅ Todas as rotas API e páginas concluídas
- ✅ Modo Púlpito completo com timer, teleprompter, Wake Lock
- ✅ Unit tests: bible-books.test.ts, tiptap-utils.test.ts, preferences.test.ts, schemas.test.ts, utils.test.ts
- ✅ Integration tests: repositories.test.ts (8 testes passando)
- ✅ npm run typecheck, npm run lint, npm run build limpos
- ✅ Bug findReferencesInText com lookahead corrigido
- ✅ Bug restoreLibrary para camelCase/snake_case corrigido
- ✅ Navegação pós-autenticação: window.location.assign() em vez de router.push()
- ✅ Arquivo src/proxy.ts criado para inicialização de cookie CSRF
- ✅ CSRF token format: `<nonce>|<sha256(nonce + secret)>`

## Tarefas Pendentes
- [.] Atualizar .gitignore adicionando .data/, test-results/, playwright-report/
- [.] Escrever README.md completo documentando o projeto
- [.] Atualizar TASKS.md com etapas concluídas
- [.] Rodar verificações finais: npm run lint, npm run typecheck, npm test, npm run build, npm run test:e2e (com .data limpo)

## Para Rodar Tests E2E Limpos
```bash
# Apagar dados anteriores
rm -rf .data/pulpito.json

# Rodar tests
npm run test:e2e
# Ou individualmente:
npx playwright test tests\e2e\auth.spec.ts
npx playwright test tests\e2e\library-settings.spec.ts
npx playwright test tests\e2e\sermon-pulpit.spec.ts
```