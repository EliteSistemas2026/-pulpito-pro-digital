# Plano Técnico — Púlpito Pro Digital

## 1. Visão geral da arquitetura

Aplicação Next.js 16 (App Router) + React 19 + TypeScript strict, executada em infraestrutura serverless (Vercel), com persistência em PostgreSQL/Neon via Prisma ORM e armazenamento de objetos privado (Vercel Blob). O cliente é uma PWA com Service Worker, IndexedDB e fila de sincronização, permitindo uso completo do modo púlpito, timer e teleprompter sem conexão.

### Camadas

```
src/app                 → Rotas (App Router), layouts, Route Handlers (/api)
src/components/ui       → Primitivos Shadcn/UI (Radix + CVA + Tailwind)
src/components/shell    → Navegação responsiva, tema, status offline/PWA
src/components/*        → Componentes de domínio (biblioteca, editor, púlpito...)
src/lib/auth.ts         → Auth.js v5 (JWT + Credentials + Google opcional)
src/lib/db              → Prisma (Neon) e adaptador local para desenvolvimento
src/lib/repositories    → Operações de dados com isolamento obrigatório por userId
src/lib/storage         → Vercel Blob (produção) / disco privado (desenvolvimento)
src/lib/validations     → Esquemas Zod compartilhados cliente/servidor
src/lib/offline         → IndexedDB (idb), fila de mutações, conflitos, SW
src/lib/documents       → DOCX (mammoth/docx), PDF (pdfjs-dist/pdf-lib), PDFmake
src/lib/bible           → Metadados das 66 Escrituras, parser de referências, texto licenciado
```

## 2. Isolamento de dados e segurança

- Toda consulta ao repositório exige `userId` obtido da sessão Auth.js no servidor (`requireUser()`), nunca do corpo da requisição.
- `where: { userId }` é aplicado em todas as leituras, atualizações e exclusões; IDs inválidos ou de outro usuário retornam 404.
- Senhas com `bcryptjs` (custo 12), limitação de tentativas por IP/e-mail em memória + persistência (`audit_logs`).
- Uploads: validação de MIME, extensão, assinatura de arquivo (magic bytes) e tamanho máximo; URLs privadas servidas por `/api/documents/[id]/file` após checagem de sessão; tokens de upload direto gerados apenas no servidor.
- Nenhuma credencial no frontend; variáveis documentadas em `.env.example`.

## 3. Modelo de dados (Prisma / PostgreSQL)

Entidades exigidas: `users`, `accounts`, `sessions`, `verification_tokens`, `user_settings`, `folders`, `sermons`, `sermon_versions`, `sermon_templates`, `documents`, `document_annotations`, `tags`, `sermon_tags`, `favorites`, `preaching_history`, `preaching_sessions`, `calendar_events`, `bible_bookmarks`, `bible_notes`, `reading_progress`, `sync_operations`, `backup_records`, `audit_logs`.

- `folders.parentId` autoreferencial com validação de ciclos no serviço (ancestrais até a raiz).
- `sermons.content` e `sermon_versions.content` como `Json` (JSONB do TipTap).
- `sermons.searchVector` (`Unsupported("tsvector")`) com índice GIN e configuração `portuguese`, mantido por trigger SQL na migration (normalização sem acentos via `unaccent` quando extensão disponível).
- Exclusão lógica (`deletedAt`) em pastas, sermões e documentos, com lixeira de 30 dias e restauração em cascata.
- `version` inteiro monotonicamente incrementado em cada atualização para detecção de conflito na sincronização offline.

### Adaptador local de desenvolvimento

Sem `DATABASE_URL`, o sistema utiliza `DATA_DRIVER=local`: repositório baseado em arquivo JSON atomico em `.data/pulpito.json` e arquivos em `.data/uploads/`. Implementa as mesmas interfaces e regras de isolamento, permitindo executar, testar e demonstrar todas as funcionalidades sem credenciais externas. Em produção (Vercel), `DATABASE_URL` (pooled) + `DIRECT_URL` (migrations) ativam automaticamente o Prisma/Neon. Nenhum dado fictício é criado: o usuário cadastra sua própria conta e biblioteca.

## 4. Fluxos críticos

### Editor e salvamento automático
TipTap com extensões de formatação + blocos ministeriais customizados (`sermonBlock` com `blockType`). Conteúdo salvo como JSONB via `PATCH /api/sermons/[id]` com debounce de 1,2 s, indicador de estado, `version` otimista e criação de versão automática a cada 20 revisões ou manualmente. Colagem do Word normalizada pelo PasteRule/parser HTML do TipTap.

### DOCX / PDF
- DOCX → `mammoth.convertToHtml` + parser HTML→JSON do TipTap; aviso de formatações não preservadas; original mantido em blob privado com download autenticado.
- Editor → DOCX via biblioteca `docx`; → PDF via `pdfmake` com fontes latin-1, margens, cabeçalho/rodapé e paginação configuráveis; → TXT/HTML.
- PDF → `pdfjs-dist` (canvas + camada de texto para busca/seleção), miniaturas, anotações persistidas em `document_annotations`, página atual em `reading_progress`; "Converter PDF em sermão editável" extrai texto por página para o editor; anotações exportadas com `pdf-lib` (quando aplicável). OCR opcional depende de serviço externo configurável e é claramente sinalizado quando indisponível.

### Modo Púlpito
Rota dedicada somente leitura, requisição de Fullscreen API com fallback imersivo, Wake Lock (com reaquisição em `visibilitychange`), índice de tópicos extraído dos blocos do sermão, progresso, ajustes visuais persistidos, timer baseado em timestamps (`Date.now()`) com persistência em `localStorage`/IndexedDB e estado nominal mesmo após recarregamento, teleprompter por `requestAnimationFrame`, atalhos de teclado compatíveis com controles Bluetooth (PageUp/PageDown/Espaço/Setas).

### Offline e sincronização
Service Worker com estratégia network-first para navegação e cache-first para assets imutáveis; **nunca** intercepta requisições durante modo púlpito de documento preparado. IndexedDB (`idb`) armazena: biblioteca de metadados, conteúdo completo dos sermões marcados offline, arquivos blob (PDF), anotações, preferências e fila `sync_operations`. "Preparar para ministração" baixa sermão + PDF + referências e confirma disponibilidade local. Fila envia mutações ao reconectar com resolução de conflito por `version` (servidor vence / pergunta ao usuário em conflito). Logout limpa dados locais após confirmar ausência de alterações pendentes.

## 5. PWA e tema

`src/app/manifest.ts`, ícones gerados 192/512/maskable/apple-touch, `theme-color`, `display: standalone`, prompt de instalação (`beforeinstallprompt`) e instruções para iOS. Tema claro/escuro/automático com `next-themes` + tokens CSS Tailwind 4 (azul-marinho `#0B1F3A`, dourado `#C9A227`).

## 6. Testes e qualidade

Vitest para lógica pura (parser de referências, timer, hierarquia de pastas, isolamento do repositório, conversores), Playwright para fluxos E2E (autenticação, editorial, modo púlpito, offline). `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` executados na finalização.

## 7. Variáveis de ambiente

Ver `.env.example`. Serviços externos opcionais (Google OAuth, Resend, Vercel Blob) são ativados somente quando suas credenciais estão presentes; a interface informa claramente quando uma integração não está configurada em vez de simulá-la.
