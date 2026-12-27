# TASKS.md — Púlpito Pro Digital

Registro de andamento por etapa. Atualizado ao concluir cada etapa.

## Etapa 1 — Fundação
- [x] Análise de requisitos e plano técnico (ARQUITETURA.md)
- [ ] Configuração do projeto (Next.js 16, Tailwind 4, TypeScript strict, dependências)
- [ ] Esquema Prisma/PostgreSQL (24 entidades, índices, migration FTS português) + adaptador local
- [ ] Autenticação Auth.js (login, cadastro, recuperação, alteração de senha, perfil, Google opcional)
- [ ] Layout responsivo (sidebar recolhível, tablet, mobile), tema claro/escuro/automático
- [ ] Dashboard com indicadores, atalhos, recentes e próximas ministrações

## Etapa 2 — Biblioteca
- [ ] Pastas/subpastas hierárquicas (criar, renomear, mover, duplicar, excluir, restaurar, favoritar, cores/ícones, anti-ciclo, breadcrumbs, lista/grade, seleção múltipla, drag & drop)
- [ ] Sermões CRUD completo (metadados, status, tipos, tags, duplicar)
- [ ] Editor TipTap (formatação completa, blocos ministeriais, modelos, find/replace, contagem, autosave)
- [ ] Favoritos, tags, fixação e arquivamento
- [ ] Pesquisa global PostgreSQL FTS (português, sem acentos, filtros, destaques)

## Etapa 3 — Documentos
- [ ] Upload seguro (validação MIME/assinatura/tamanho, progresso, cancelamento, downloads autorizados)
- [ ] Importação DOCX (mammoth) + exportação DOCX (docx)
- [ ] Visualizador PDF (pdfjs-dist: páginas, zoom, busca, miniaturas, anotações, marcadores, última página)
- [ ] Conversão PDF → sermão editável; anotações exportadas (pdf-lib)
- [ ] Exportação PDF/TXT/HTML/ZIP, impressão e compartilhamento nativo

## Etapa 4 — Ministração
- [ ] Modo Púlpito (tela cheia, imersivo, somente leitura, ajustes visuais, índice, progresso, gestos, teclado/Bluetooth, Wake Lock)
- [ ] Timer/Cronômetro (timestamp, modos, predefinições, cores, posição, persistência, histórico)
- [ ] Teleprompter (rolagem automática, velocidade, controles)

## Etapa 5 — PWA e Offline
- [ ] Manifest, ícones 192/512/maskable/apple, instalação e instruções iOS
- [ ] Service Worker com atualização segura
- [ ] IndexedDB + "Preparar para ministração" + fila de sincronização e conflitos
- [ ] Indicadores de conexão/sincronização e limpeza segura no logout

## Etapa 6 — Recursos complementares
- [ ] Agenda ministerial (mensal/semanal/lista, vínculo com sermão)
- [ ] Histórico de ministrações e estatísticas
- [ ] Bíblia e referências (66 livros, parser, favoritos, anotações, painel lateral)
- [ ] Versionamento, lixeira (30 dias), backup/importação/zip
- [ ] Configurações completas por usuário

## Etapa 7 — Finalização
- [ ] Testes unitários, integração e E2E
- [ ] Auditoria de segurança, lint, typecheck e build de produção
- [ ] README, .env.example, .gitignore e preparação Vercel/GitHub
