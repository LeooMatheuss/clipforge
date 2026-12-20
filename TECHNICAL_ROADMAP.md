# TECHNICAL_ROADMAP.md — ClipForge

> Referência de **planejamento**: problemas identificados, melhorias, prioridades e ordem de execução.
> Como implementar → [ENGINEERING_STANDARDS.md](ENGINEERING_STANDARDS.md).
> Como o sistema funciona hoje → [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).
>
> Última revisão: 2026-12-19 · commit `8fa8995`.

---

## 1. Visão geral

### 1.1 Objetivo
Centralizar o diagnóstico técnico do ClipForge e organizar sua evolução, distinguindo o que está
**comprovado**, o que é **risco**, o que é **recomendado** e o que foi **aprovado**.

### 1.2 Situação atual
- Base pequena (~6,8 mil linhas TS/TSX), bem modularizada, `strict`, typecheck limpo, 48 testes passando (incluindo integração real com FFmpeg).
- Pré-release: sem release, sem pacote validado; CI no GitHub Actions passando desde 2026-12-19 (DEVOPS-001).
- Defeitos com evidência forte no código que provavelmente afetam o uso básico (estilo da UI, drag & drop, encerramento da fila).
- Superfície IPC sem validação e runtime Electron fora de suporte.

### 1.3 Status possíveis de um item
| Status | Significado |
|---|---|
| **Recomendada** | Identificada nesta análise; **não aprovada** pelo responsável do projeto |
| **Aprovada** | Responsável aprovou; pode ser implementada |
| **Em andamento** | Branch/PR aberto |
| **Concluída** | Implementada **e** validada com evidência (§8) |
| **Descartada** | Rejeitada; ver §9 |

> **ENG-001** (2026-12-19), **DEVOPS-001** e **ENG-002** (2026-12-20) foram aprovados e concluídos. Os demais itens são recomendações derivadas da
> investigação de 2026-12-19 e aguardam decisão.

### 1.4 Critérios de priorização
1. Segurança e integridade de dados do usuário (nunca perder/alterar arquivos, nunca expor o sistema).
2. Funcionalidade básica prometida (importar → marcar → exportar) funcionando de fato.
3. Pré-requisitos para distribuir o app a terceiros.
4. Qualidade, manutenção e performance.
5. Novas capacidades.

Escala: **P0** risco imediato · **P1** resolver antes de distribuir/ampliar uso · **P2** qualidade/manutenção/escala · **P3** otimizações · **P4** estratégico.
Complexidade: **S** (≤ 1 dia) · **M** (alguns dias) · **L** (1+ semana). Estimativas qualitativas, não prazos.

### 1.5 Regras de atualização
- Novos problemas entram como **Recomendada** com ID único `<CATEGORIA>-NNN` (não reutilizar IDs).
- Só o responsável do projeto muda um item para **Aprovada**; registrar data.
- **Concluída** exige evidência (§8): commit/PR, testes executados, verificação manual quando aplicável.
- Ao concluir, atualizar PROJECT_CONTEXT (estado real) e, se mudou padrão, ENGINEERING_STANDARDS.
- Ideias sem análise técnica não entram como item; podem ir para uma nota em §2.4 até serem analisadas.

---

## 2. Diagnóstico técnico atual

### 2.1 Problemas comprovados (evidência no código ou em artefato)
| ID | Problema | Evidência |
|---|---|---|
| ENG-001 | Tailwind não gerava classes utilitárias (**resolvido** em 2026-12-19) | `tailwind.config.js` → `content: ['./src/renderer/...']` (inexistente); CSS do build sem `flex-1`, `h-screen`, `bg-accent` |
| ENG-003 | Encerramento normal cancela a fila inteira | `index.ts:73-78` chama `cancelAll()`, que marca `processing`, `pending`, `paused`, `interrupted` como `cancelled` |
| ENG-004 | Configurações sem efeito | `cacheMaxMb`/`pruneThumbnailCache` sem chamada; `cacheDir` ignorado por `@core/paths`; `language`/`theme` sem consumidor; `enqueueSegments` lê `getSetting('defaultExportDir')` (chave inexistente) |
| ENG-005 | "Arquivo ausente/relocalização" não funciona | `markMediaMissing` sem chamada; `relocateMedia` sem botão na UI |
| ENG-007 | Atalhos com Alt nunca disparam; código morto | `EditorView.tsx:75` ignora Alt; `SettingsView.tsx:28` grava `Alt+`; `switch` com casos duplicados |
| SEC-001 | IPC sem validação; caminhos arbitrários | `ipc.ts`: `export:open-path` → `shell.openPath(p)`; `media:probe`, `media:exists`, `media:import-paths` aceitam qualquer caminho |
| SEC-002 | Runtime Electron 33 fora de suporte; 27 vulnerabilidades no `npm audit` (5 críticas) | `node_modules/electron` 33.4.11; `npm audit` em 2026-12-19 |
| SEC-003 | Servidor local com CORS `*` e token derivado do caminho | `preview.ts:38,85,93` |
| DOC-001 | Docs de usuário divergem do código | ver item |

### 2.2 Riscos potenciais (alta probabilidade, falta confirmação manual)
| ID | Risco |
|---|---|
| ENG-002 | Drag & drop usa `File.path`, removido no Electron 32 → importação por arrastar sem efeito |
| ENG-006 | `codecOf` trata qualquer codec desconhecido como `h264` → modo auto pode copiar codec diferente do escolhido em MKV/MOV |
| ENG-009 | Abrir vídeo da Biblioteca sem projeto deixa o editor sem a mídia na lista |
| SEC-004 | `Range` inválido pode lançar após `writeHead` e derrubar o processo principal |
| DB-002 | Banco corrompido impede abertura do app; escritas múltiplas sem transação |
| DEVOPS-002 | Pacote AppImage/.deb nunca validado (sql.js WASM dentro do asar, dependência de ffmpeg) |

### 2.3 Dívida técnica
Inventário em §7.

### 2.4 Melhorias recomendadas / aprovadas / em andamento / concluídas
| Situação | Itens |
|---|---|
| Recomendadas | todas as de §3, exceto ENG-001, ENG-002 e DEVOPS-001 |
| Aprovadas | — |
| Em andamento | — |
| Concluídas | ENG-001, DEVOPS-001, ENG-002 (§8) |

---

## 3. Registro de melhorias

Visão consolidada:

| ID | Título | Cat. | Prio | Compl. | Status |
|---|---|---|---|---|---|
| ENG-001 | Corrigir `content` do Tailwind | ENG/UX | P1 | S | **Concluída** (2026-12-19) |
| ENG-002 | Drag & drop com `webUtils.getPathForFile` | ENG | P1 | S | **Concluída** (2026-12-20) |
| ENG-003 | Encerramento e recuperação corretos da fila | ENG | P1 | M | Recomendada |
| SEC-001 | Validar IPC e reduzir superfície | SEC | P1 | M | Recomendada |
| SEC-002 | Atualizar Electron e toolchain vulnerável | SEC | P1 | M | Recomendada |
| DEVOPS-002 | Validar empacotamento Linux | DEVOPS | P1 | M | Recomendada |
| ENG-004 | Fazer configurações terem efeito (ou removê-las) | ENG | P2 | M | Recomendada |
| ENG-005 | Detecção de mídia ausente e relocalização | ENG | P2 | S | Recomendada |
| ENG-006 | Corrigir decisão de stream copy por codec | ENG | P2 | S | Recomendada |
| ENG-009 | Associar mídia ao projeto criado a partir da Biblioteca | ENG | P2 | S | Recomendada |
| SEC-003 | Endurecer servidor de mídia local | SEC | P2 | S | Recomendada |
| SEC-004 | Validar cabeçalho `Range` | SEC | P2 | S | Recomendada |
| DB-001 | Versionamento de schema e migrations | DB | P2 | M | Recomendada |
| DB-002 | Transações, recuperação de banco corrompido e backup | DB | P2 | M | Recomendada |
| PERF-001 | Reduzir custo de eventos de progresso | PERF | P2 | M | Recomendada |
| QA-001 | Testes de job-manager, storage e IPC | QA | P2 | M | Recomendada |
| DEVOPS-001 | CI com typecheck e testes | DEVOPS | P2 | S | **Concluída** (2026-12-20) |
| OBS-001 | Log local estruturado | OBS | P2 | S | Recomendada |
| DOC-001 | Alinhar documentação de usuário ao código | DOC | P2 | S | Recomendada |
| ENG-007 | Atalhos com Alt e remoção de código morto | ENG | P3 | S | Recomendada |
| ENG-008 | Token `{index}` por lote | ENG | P3 | S | Recomendada |
| QA-002 | ESLint, Prettier, `engines`/`.nvmrc` | QA | P3 | S | Recomendada |
| PERF-002 | Cancelamento/progresso em análises e cache do binário | PERF | P3 | S | Recomendada |
| SEC-005 | Guardas de navegação e Electron Fuses | SEC | P3 | S | Recomendada |
| QA-003 | E2E automatizado (Playwright) | QA | P4 | L | Recomendada |
| FEAT-001 | Serviços de IA locais (transcrição) | FEAT | P4 | L | Planejada no README, não aprovada |
| FEAT-002 | Aceleração de encode por GPU | FEAT | P4 | M | Planejada no README, não aprovada |

Todos registrados em **2026-12-19**. Data de conclusão: —.

---

### ENG-001 — Corrigir `content` do Tailwind
- **Categoria:** ENG / UX · **Prioridade:** P1 · **Complexidade:** S
- **Descrição:** `tailwind.config.js` procura classes em `./src/renderer/index.html` e `./src/renderer/src/**`, caminhos que não existem desde a reorganização para `apps/desktop/renderer`.
- **Motivação / problema:** sem classes utilitárias no CSS gerado, layout (flex, grid, alturas, cores) não é aplicado; o app fica visualmente quebrado.
- **Benefício:** UI renderiza como projetada.
- **Dependências:** nenhuma. **Módulos:** `tailwind.config.js` (possivelmente `postcss.config.js` se o caminho base precisar ser absoluto).
- **Critérios de aceite:** CSS de `npm run build` contém `.flex-1`, `.h-screen`, `.bg-surface-900`, `.bg-accent`; UI em `npm run dev` exibe sidebar e editor com layout correto.
- **Validação:** `grep` no CSS gerado + verificação visual das 7 views (registrar captura no PR).
- **Status:** **Concluída** em 2026-12-19 (aprovada e implementada no mesmo dia; commit `e231bc7`). `content` agora usa caminhos absolutos de `apps/desktop/renderer`.
- **Evidência (2026-12-19):** `npm run build` ok; CSS passou de 12,3 kB para 26,8 kB e contém `.flex-1`, `.h-screen`, `.bg-surface-900`, `.bg-accent`, `.grid-cols-3`, `hover:bg-accent-hover`; `npm run typecheck` ok; `npm test` 48/48. Verificação visual em `npm run dev` confirmada pelo responsável: barra lateral com fundo escuro e ícones; Editor com lista de vídeos, player, timeline e painel de clipes lado a lado.

### ENG-002 — Drag & drop com `webUtils.getPathForFile`
- **Categoria:** ENG · **Prioridade:** P1 · **Complexidade:** S
- **Descrição:** `LibraryView` (drop) e `EditorView` (input oculto) obtêm caminho por `(File).path`, removido no Electron 32.
- **Problema:** arrastar vídeos para a Biblioteca não importa nada (paths vazios são filtrados silenciosamente).
- **Benefício:** funcionalidade documentada volta a funcionar.
- **Dependências:** coordenar com SEC-001 (o novo método do preload também precisa de validação). **Módulos:** `preload/index.ts` (expor `getPathForFile` via `webUtils`), `LibraryView.tsx`, `EditorView.tsx`.
- **Critérios de aceite:** arrastar 2 vídeos válidos e 1 `.txt` → 2 importados, 1 ignorado com motivo.
- **Validação:** teste manual documentado no PR (e cenário no E2E quando QA-003 existir).
- **Status:** Concluída — aprovado, implementado e validado em 2026-12-20. O preload expõe `getPathForFile(file)` via `webUtils.getPathForFile` (retorna '' para objetos que não são `File` ou sem caminho); `LibraryView` (drop) e `EditorView` (input oculto) usam essa função no lugar de `File.path`. `npm run typecheck` ok; `npm test` 48/48; `npm run build` ok. Teste manual do critério de aceite (2 vídeos + 1 `.txt` arrastados) confirmado pelo responsável.

### ENG-003 — Encerramento e recuperação corretos da fila
- **Categoria:** ENG · **Prioridade:** P1 · **Complexidade:** M
- **Descrição:** (1) `before-quit` chama `cancelAll()`, cancelando jobs em execução **e pendentes**; o comentário diz que deveriam virar `interrupted`. (2) O arquivo parcial dos jobs em execução não é removido nesse caminho. (3) No boot, `openDb` marca `interrupted` e `recoverInterrupted` imediatamente volta para `pending`, então o estado `interrupted` nunca é visto pelo usuário e a fila não inicia sozinha — contradizendo `docs/USAGE.md`.
- **Problema:** usuário que fecha o app durante um lote perde toda a fila pendente.
- **Benefício:** comportamento de recuperação prometido e previsível.
- **Dependências:** nenhuma; QA-001 recomendado junto. **Módulos:** `apps/desktop/electron/index.ts`, `packages/job-manager/jobManager.ts`, `packages/storage/db.ts`, `QueueView.tsx`, `docs/USAGE.md`.
- **Critérios de aceite:** ao fechar com jobs `processing` → ficam `interrupted` e parciais removidos; `pending`/`paused` permanecem; ao reabrir, usuário vê `interrupted` e pode reprocessar (ou a política decidida — retomar automaticamente — é aplicada e documentada).
- **Validação:** teste unitário do `JobManager` com runner falso + teste manual fechar/reabrir.
- **Status:** Recomendada. **Decisão necessária:** retomar automaticamente ou aguardar o usuário.

### SEC-001 — Validar IPC e reduzir superfície
- **Categoria:** SEC · **Prioridade:** P1 · **Complexidade:** M
- **Descrição:** nenhum handler valida argumentos. `export:open-path` passa caminho arbitrário a `shell.openPath` (abre/executa com o app padrão do SO). `media:probe`, `media:exists`, `media:import-paths` permitem sondar qualquer caminho. `ExportSettings` (CRF, dimensões, `cropRegion`, `audioTrackIndex`, volume) chegam sem limites aos argumentos/filtros do FFmpeg. Métodos expostos sem uso na UI: `probeFile`, `mediaExists`, `relocateMedia` (até ENG-005), `openPath`; handler morto `sys:check-path`.
- **Motivação:** com `sandbox`+`contextIsolation`+CSP, a exploração exige comprometer o renderer, mas a bridge é a última barreira (defesa em profundidade).
- **Benefício:** renderer comprometido não consegue abrir/executar arquivos arbitrários nem injetar parâmetros inválidos no FFmpeg.
- **Dependências:** nenhuma; ENG-002 e ENG-005 devem usar os mesmos validadores. **Módulos:** `apps/desktop/electron/ipc.ts`, `apps/desktop/preload/index.ts`, `packages/shared-types`, novo validador (sem nova dependência, ou com dependência justificada).
- **Critérios de aceite:** todo handler valida tipos/limites e rejeita entrada inválida com erro tipado; `openPath` removido ou restrito a `outputPath` de jobs existentes; `showInFolder` restrito a outputs conhecidos; métodos sem uso removidos do preload; `ExportSettings` normalizado no main (CRF 0–51, dimensões pares e ≤ 8192, `cropRegion` em [0,1] com x+w≤1, y+h≤1, volume 0–200, `audioTrackIndex` existente na mídia).
- **Validação:** testes unitários dos validadores; revisão de segurança do PR.
- **Status:** Recomendada.

### SEC-002 — Atualizar Electron e toolchain vulnerável
- **Categoria:** SEC · **Prioridade:** P1 · **Complexidade:** M
- **Descrição:** Electron 33.4.11 está fora da janela de suporte (o upstream mantém as 3 majors mais recentes). `npm audit`: 27 vulnerabilidades (13 moderadas, 9 altas, 5 críticas) em `electron`, `electron-builder`/`app-builder-lib`, `tar`, `esbuild`, `vitest`, entre outras. `npm audit --omit=dev` = 0 porque o Electron é `devDependency`, mas **o runtime Electron é distribuído no pacote**.
- **Benefício:** correções de segurança do Chromium/Node embarcados.
- **Dependências:** antes de DEVOPS-002 (validar o pacote já na versão nova); ENG-002 ajuda (API `webUtils`). **Módulos:** `package.json`, `package-lock.json`, possivelmente `electron-vite`/`vite`/`vitest` (compatibilidade de majors).
- **Critérios de aceite:** Electron em major suportada; `npm audit` sem *high/critical* em pacotes que entram no artefato; typecheck e testes verdes; app abre e exporta.
- **Validação:** `npm audit` anexado ao PR; procedimento E2E manual.
- **Status:** Recomendada. Requer autorização (atualiza dependências).

### DEVOPS-002 — Validar empacotamento Linux
- **Categoria:** DEVOPS · **Prioridade:** P1 · **Complexidade:** M
- **Descrição:** `npm run package` nunca foi validado nesta revisão. Pontos de atenção: `sql.js` carrega o `.wasm` via `require.resolve` dentro do `asar`; `.deb` sem `depends: ffmpeg`; metadados `author`/`homepage` placeholder; AppImage depende de ffmpeg do host.
- **Benefício:** artefato distribuível confiável.
- **Dependências:** ENG-001, SEC-002. **Módulos:** `electron-builder.yml`, `package.json`.
- **Critérios de aceite:** AppImage e .deb instalam/abrem em Ubuntu limpo; banco criado; exportação funciona; `.deb` declara dependência de ffmpeg; app exibe mensagem clara se ffmpeg ausente.
- **Validação:** checklist manual em VM/container com display; registrar versão do SO e resultados.
- **Status:** Recomendada.

### ENG-004 — Fazer configurações terem efeito (ou removê-las)
- **Categoria:** ENG · **Prioridade:** P2 · **Complexidade:** M
- **Descrição:** `defaultExportDir` não pré-preenche o diálogo e o fallback do `JobManager` lê chave inexistente; `cacheMaxMb` não poda nada (cache de prévias pode crescer sem limite); `cacheDir` é ignorado; `language` e `theme` não têm efeito.
- **Benefício:** UI honesta ("nada falso") e disco sob controle.
- **Dependências:** nenhuma. **Módulos:** `ExportDialog.tsx`, `jobManager.ts`, `settings.ts`, `@core/paths`, `@media-engine/thumbnails|preview|waveform`, `SettingsView.tsx`.
- **Critérios de aceite:** cada campo de Configurações tem efeito observável **ou** é removido da UI; poda de cache cobre thumbs, waveform e preview.
- **Validação:** testes unitários da poda; teste manual de cada configuração.
- **Status:** Recomendada. **Decisão necessária:** implementar i18n/tema ou remover os campos.

### ENG-005 — Detecção de mídia ausente e relocalização
- **Categoria:** ENG · **Prioridade:** P2 · **Complexidade:** S
- **Descrição:** `missing` nunca é atualizado; não há botão para `relocateMedia`. `relocateMedia` também não atualiza `id`/hash nem caches.
- **Benefício:** cumpre funcionalidade anunciada; evita jobs falhando por arquivo movido.
- **Dependências:** SEC-001 (validação). **Módulos:** `repos.ts`, `ipc.ts`, `LibraryView.tsx`, `EditorView.tsx`.
- **Critérios de aceite:** ao listar mídias, inexistentes aparecem como ausentes; botão "Relocalizar" valida novo arquivo por ffprobe e atualiza o registro.
- **Validação:** teste de integração do repositório + teste manual.
- **Status:** Recomendada.

### ENG-006 — Corrigir decisão de stream copy por codec
- **Categoria:** ENG · **Prioridade:** P2 · **Complexidade:** S
- **Descrição:** em `canStreamCopy`, `codecOf()` retorna `'h264'` para qualquer codec fora de hevc/vp9. Uma origem MPEG-2/ProRes com saída H.264 em MKV/MOV no modo auto é considerada "mesmo codec" e copiada, mantendo o codec original.
- **Benefício:** saída respeita o codec escolhido.
- **Dependências:** nenhuma. **Módulos:** `packages/export-engine/exportPlan.ts`, `tests/unit/exportPlan.test.ts`.
- **Critérios de aceite:** teste com `videoCodec: 'mpeg2video'` + `h264` + `mkv` → `ok=false`.
- **Validação:** teste unitário novo.
- **Status:** Recomendada.

### ENG-009 — Associar mídia ao projeto criado a partir da Biblioteca
- **Categoria:** ENG · **Prioridade:** P2 · **Complexidade:** S
- **Descrição:** `LibraryView.openInEditor` cria projeto quando não há um aberto, mas a mídia permanece com `project_id NULL`; `openProject` recarrega mídias filtradas pelo novo projeto e a mídia selecionada some da lista do editor.
- **Dependências:** nenhuma. **Módulos:** `LibraryView.tsx`, `store.ts`, possivelmente novo canal IPC para associar mídia (seguir SEC-001).
- **Critérios de aceite:** fluxo "Biblioteca → clicar vídeo (sem projeto)" abre o editor com timeline e lista contendo o vídeo; clipes persistem no projeto.
- **Validação:** teste manual; confirmar primeiro o defeito.
- **Status:** Recomendada (defeito inferido da leitura do código).

### SEC-003 — Endurecer servidor de mídia local
- **Categoria:** SEC · **Prioridade:** P2 · **Complexidade:** S
- **Descrição:** `Access-Control-Allow-Origin: *` permite que qualquer página aberta no navegador do usuário leia, via `fetch`, mídias registradas, se souber a porta e o caminho (token = `sha1(caminho)` é calculável). `routeMap` nunca expira. O README afirma "tokens não enumeráveis".
- **Benefício:** apenas o renderer do app acessa as mídias.
- **Dependências:** nenhuma. **Módulos:** `packages/media-engine/preview.ts`, CSP em `index.html` (se mudar origem).
- **Critérios de aceite:** tokens aleatórios (`randomBytes`) por sessão; CORS removido ou restrito à origem do app; requisição sem token válido → 404; README corrigido.
- **Validação:** teste unitário do servidor (requisição com e sem token; `Origin` externo).
- **Status:** Recomendada.

### SEC-004 — Validar cabeçalho `Range`
- **Categoria:** SEC / confiabilidade · **Prioridade:** P2 · **Complexidade:** S
- **Descrição:** `bytes=500-100` ou início ≥ tamanho resultam em `createReadStream` com faixa inválida após `writeHead(206)`; o `catch` tenta `writeHead(500)` com cabeçalhos já enviados, lançando fora do `try` no processo principal.
- **Benefício:** requisição malformada não derruba o app.
- **Módulos:** `preview.ts`.
- **Critérios de aceite:** faixas inválidas → `416` com `Content-Range: bytes */<tamanho>`; erros de stream tratados.
- **Validação:** teste unitário com faixas válidas, sufixo, invertidas e fora do arquivo.
- **Status:** Recomendada.

### DB-001 — Versionamento de schema e migrations
- **Categoria:** DB · **Prioridade:** P2 · **Complexidade:** M
- **Descrição:** schema aplicado com `CREATE TABLE IF NOT EXISTS`; não há `user_version` nem migrações. Qualquer alteração de coluna em bancos existentes é impossível sem código ad-hoc.
- **Benefício:** evolução segura do modelo (ex.: FKs, novas colunas).
- **Dependências:** antes de qualquer mudança não aditiva de schema; antes de DB-002 (FKs/transações). **Módulos:** `packages/storage/db.ts`.
- **Critérios de aceite:** `PRAGMA user_version` controlado; migrações numeradas idempotentes; teste abre banco v0 e migra; backup do arquivo antes de migrar.
- **Validação:** teste de integração com banco fixture gerado em teste (nunca banco real).
- **Status:** Recomendada.

### DB-002 — Transações, recuperação de banco corrompido e backup
- **Categoria:** DB · **Prioridade:** P2 · **Complexidade:** M
- **Descrição:** `saveSegments` e `deleteProject` fazem várias escritas sem transação; exceção no meio deixa estado parcial. `openDb` lança se o arquivo estiver corrompido, impedindo o app de abrir. Não há cópia de segurança.
- **Benefício:** integridade e resiliência dos projetos do usuário.
- **Dependências:** DB-001 (recomendado). **Módulos:** `db.ts`, `repos.ts`.
- **Critérios de aceite:** escritas múltiplas em `BEGIN/COMMIT/ROLLBACK`; banco ilegível é renomeado (`.corrupt-<data>`) e o app abre com banco novo + aviso; backup rotativo (ex.: último bom ao abrir).
- **Validação:** testes de integração com arquivo inválido e falha simulada no meio de `saveSegments`.
- **Status:** Recomendada.

### PERF-001 — Reduzir custo de eventos de progresso
- **Categoria:** PERF · **Prioridade:** P2 · **Complexidade:** M
- **Descrição:** cada bloco de progresso do FFmpeg (≈ 2×/s por job) faz `updateJob` (agenda `db.export()` do banco inteiro) e emite evento; o renderer então chama `listJobs` (até 500 linhas com `JSON.parse` de `settings_json`) a cada evento. Com 8 jobs concorrentes e histórico grande, o custo cresce.
- **Benefício:** UI e main mais leves em lotes grandes.
- **Dependências:** QA-001 (testes do JobManager) recomendado. **Módulos:** `jobManager.ts`, `App.tsx`, `store.ts`.
- **Critérios de aceite:** progresso mantido em memória e persistido só em mudança de estado (ou com throttle ≥ 2 s); renderer aplica deltas de `JobEvent` sem recarregar a lista.
- **Validação:** medição antes/depois (tempo de `flushDb` e chamadas `listJobs` por minuto com 8 jobs).
- **Status:** Recomendada.

### QA-001 — Testes de job-manager, storage e IPC
- **Categoria:** QA · **Prioridade:** P2 · **Complexidade:** M
- **Descrição:** `tests/integration/` está vazio. Não há testes para a máquina de estados da fila, repositórios, settings, servidor de preview e validação de IPC.
- **Benefício:** permite corrigir ENG-003, PERF-001, DB-* com segurança.
- **Dependências:** pode exigir injeção do caminho do banco/`userData` (hoje `@core/paths` depende de `electron.app`). **Módulos:** `tests/integration/*`, pequenos ajustes de injeção.
- **Critérios de aceite:** testes cobrindo transições da fila (enqueue, pause, resume, cancel, retry, falha, recuperação), CRUD dos repositórios e servidor de mídia.
- **Validação:** `npm test` verde no CI.
- **Status:** Recomendada.

### DEVOPS-001 — CI com typecheck e testes
- **Categoria:** DEVOPS · **Prioridade:** P2 · **Complexidade:** S
- **Descrição:** não existia `.github/workflows`.
- **Benefício:** gate automático de merge (ENGINEERING_STANDARDS §8.3).
- **Módulos:** `.github/workflows/ci.yml` (novo).
- **Critérios de aceite:** workflow em PR e push para `main`/`development`: `npm ci`, `apt install ffmpeg`, `npm run typecheck`, `npm test`, `npm audit --omit=dev`; proteção de branch exigindo o check (configuração no GitHub, pelo responsável).
- **Validação:** execução verde registrada.
- **Status:** **Concluída** em 2026-12-20 — aprovado e implementado em 2026-12-19 (`.github/workflows/ci.yml`): Ubuntu 24.04, Node 22, `npm ci`, ffmpeg via apt, typecheck, testes, build e `npm audit --omit=dev --audit-level=high`. Passos executados localmente com sucesso (typecheck ok, 48/48, build ok, audit 0). Primeira execução verde no GitHub Actions em 2026-12-19: run `50567731196` (PR #1, commit `aefa7e0`), job em 1m32s, todos os passos com sucesso, FFmpeg 6.1.1 no runner. Proteção configurada em 2026-12-20 a pedido do responsável: ruleset `CI obrigatório (main, development)` (id 30020823, ativo) com a regra `required_status_checks` exigindo `typecheck · test · build` (GitHub Actions) em `refs/heads/main` e `refs/heads/development`; sem exigência de branch atualizada; sem bypass. Confirmado via `GET /rules/branches/{main,development}`.

### OBS-001 — Log local estruturado
- **Categoria:** OBS · **Prioridade:** P2 · **Complexidade:** S
- **Descrição:** só `console.log`; `docs/INSTALL.md` menciona `~/.config/clipforge/logs` "se existir" — não existe. Erros completos do FFmpeg se perdem (só o resumo fica no job).
- **Benefício:** diagnóstico de falhas em máquinas de usuários.
- **Módulos:** novo logger em `@core` (sem dependência, ou dependência justificada), `jobManager.ts`, `index.ts`.
- **Critérios de aceite:** log JSON por linha em `userData/logs/`, rotação por tamanho, `jobId` em mensagens de job, stderr do FFmpeg completo em falhas; nada enviado pela rede.
- **Validação:** teste unitário do logger; inspeção manual após falha induzida.
- **Status:** Recomendada.

### DOC-001 — Alinhar documentação de usuário ao código
- **Categoria:** DOC · **Prioridade:** P2 · **Complexidade:** S
- **Divergências encontradas:**
  - `docs/INSTALL.md`: pacotes em `dist/` → código gera em `release/`.
  - `docs/USAGE.md`: `S` "cria clipe a partir das marcas" → código **divide** o clipe selecionado (README está correto).
  - `docs/USAGE.md`: jobs voltam "como interrompidos" após fechar → ver ENG-003.
  - README/USAGE: conversão de áudio "AAC/MP3/Opus" → apenas AAC (Opus em WEBM); codec VP9 só via container WEBM (não há opção VP9 no seletor).
  - README: "tokens não enumeráveis" (SEC-003); "detecção de arquivo movido/ausente com relocalização" (ENG-005).
  - README: "100% offline … telemetria desativada" — correto.
- **Critérios de aceite:** cada divergência corrigida no documento ou resolvida pelo item técnico correspondente.
- **Status:** Recomendada. Não alterado nesta revisão (fora do escopo autorizado: apenas os três documentos de governança).

### ENG-007 — Atalhos com Alt e remoção de código morto
- **Categoria:** ENG · **Prioridade:** P3 · **Complexidade:** S
- **Descrição:** unificar a serialização de atalhos entre `SettingsView` e `EditorView` (incluir Alt); remover casos duplicados do `switch`; remover código sem uso listado em PROJECT_CONTEXT §13.4 e a devDependency `@types/better-sqlite3`; consolidar lista de extensões duplicada (`ipc.ts` × `@core/paths`).
- **Critérios de aceite:** atalho com Alt configurado dispara; `grep` não encontra os símbolos removidos; typecheck/testes verdes.
- **Status:** Recomendada.

### ENG-008 — Token `{index}` por lote
- **Categoria:** ENG · **Prioridade:** P3 · **Complexidade:** S
- **Descrição:** `{index}` começa em `listJobs(1000).length + 1` (contagem global de jobs), não em 1 por exportação; muda depois de "Limpar". A prévia do nome no diálogo mostra índice 1, divergindo do resultado.
- **Critérios de aceite:** índice do lote = ordem do clipe (1..N); prévia e resultado coincidem; teste unitário.
- **Status:** Recomendada. **Decisão necessária:** índice por lote ou por ordem no projeto.

### QA-002 — ESLint, Prettier, `engines`/`.nvmrc`
- **Categoria:** QA · **Prioridade:** P3 · **Complexidade:** S
- **Descrição:** sem lint/format; comentários `eslint-disable` órfãos; versão de Node não fixada.
- **Critérios de aceite:** configs commitadas reproduzindo o estilo atual; `npm run lint` no CI; `engines.node` e `.nvmrc`.
- **Status:** Recomendada (adiciona dependências de dev — requer autorização).

### PERF-002 — Cancelamento/progresso em análises e cache do binário
- **Categoria:** PERF · **Prioridade:** P3 · **Complexidade:** S
- **Descrição:** `detectScenes`/`detectSilences`/`getKeyframes` decodificam o arquivo inteiro sem progresso, timeout ou cancelamento; `resolveBinary` executa `which` a cada chamada de `ffmpegPath()`.
- **Critérios de aceite:** análises canceláveis e com progresso; caminho do binário memoizado (invalidado se não existir).
- **Status:** Recomendada.

### SEC-005 — Guardas de navegação e Electron Fuses
- **Categoria:** SEC · **Prioridade:** P3 · **Complexidade:** S
- **Descrição:** não há handler `will-navigate`/`will-attach-webview`; fuses do Electron (ex.: `RunAsNode`, `EnableNodeCliInspectArguments`, integridade do asar) não configurados.
- **Critérios de aceite:** navegação para fora do app bloqueada; fuses desligando recursos não usados no pacote.
- **Dependências:** SEC-002, DEVOPS-002.
- **Status:** Recomendada.

### QA-003 — E2E automatizado (Playwright)
- **Categoria:** QA · **Prioridade:** P4 · **Complexidade:** L
- **Descrição:** automatizar o procedimento manual de `tests/e2e/README.md` (já citado no README como roadmap).
- **Dependências:** ENG-001, ENG-002, DEVOPS-001.
- **Status:** Recomendada.

### FEAT-001 — Serviços de IA locais (transcrição)
- **Categoria:** FEAT · **Prioridade:** P4 · **Complexidade:** L
- **Descrição:** README planeja transcrição (whisper), busca, melhores momentos e legendas. Existem apenas contratos em `services/ai-services/contracts.ts`.
- **Restrições obrigatórias:** processamento local por padrão; qualquer opção remota exige ADR, opt-in e avaliação LGPD (ENGINEERING_STANDARDS §5.8).
- **Status:** Planejada pelo autor (README), **não aprovada** como item de engenharia.

### FEAT-002 — Aceleração de encode por GPU
- **Categoria:** FEAT · **Prioridade:** P4 · **Complexidade:** M
- **Descrição:** encoders de hardware são detectados (`detectHwEncoders`) mas não usados em `buildExportPlan`.
- **Status:** Planejada pelo autor (README), **não aprovada**.

---

## 4. Classificação de prioridades

| Prioridade | Definição | Itens atuais |
|---|---|---|
| P0 — Crítico | Risco imediato à segurança, integridade de dados ou operação | **nenhum** identificado (o app não está distribuído e nenhum caminho de código apaga ou altera arquivos originais) |
| P1 — Alta | Resolver antes de distribuir a terceiros ou ampliar o uso | ENG-001, ENG-002, ENG-003, SEC-001, SEC-002, DEVOPS-002 |
| P2 — Média | Qualidade, manutenção, eficiência, escala | ENG-004, ENG-005, ENG-006, ENG-009, SEC-003, SEC-004, DB-001, DB-002, PERF-001, QA-001, DEVOPS-001, OBS-001, DOC-001 |
| P3 — Baixa | Otimizações e limpeza | ENG-007, ENG-008, QA-002, PERF-002, SEC-005 |
| P4 — Estratégico | Novas capacidades / mudanças de longo prazo | QA-003, FEAT-001, FEAT-002 |

---

## 5. Roadmap por fases

Sem datas: as fases definem **ordem**, não prazo.

| Fase | Objetivo | Itens | Critério de saída |
|---|---|---|---|
| 1 — Estabilização | Fluxo básico funcionando como documentado | ENG-001, ENG-002, ENG-003, ENG-009, ENG-006, DEVOPS-001 | Procedimento E2E manual passa integralmente; CI verde |
| 2 — Segurança e confiabilidade | Pronto para distribuir | SEC-001, SEC-002, SEC-003, SEC-004, DB-002, DEVOPS-002 | `npm audit` sem high/critical no artefato; pacote validado em Ubuntu limpo |
| 3 — Qualidade e manutenção | Base segura para evoluir | QA-001, DB-001, OBS-001, DOC-001, ENG-004, ENG-005, ENG-007, QA-002 | Testes de integração da fila/storage; docs sem divergências conhecidas |
| 4 — Performance e escala | Lotes grandes e vídeos longos | PERF-001, PERF-002, ENG-008 | Medições antes/depois registradas |
| 5 — Evolução funcional | Novas capacidades | FEAT-002, FEAT-001 | Após aprovação e ADR |
| 6 — Maturidade operacional | Automação completa | QA-003, SEC-005, releases versionadas com CHANGELOG | E2E automatizado no CI; releases com tag |

---

## 6. Dependências entre melhorias

```mermaid
flowchart LR
  ENG001[ENG-001 Tailwind] --> DEVOPS002[DEVOPS-002 Pacote]
  SEC002[SEC-002 Electron] --> DEVOPS002
  SEC002 --> SEC005[SEC-005 Fuses]
  DEVOPS002 --> SEC005
  SEC001[SEC-001 IPC] -.validadores.-> ENG002[ENG-002 Drag&drop]
  SEC001 -.validadores.-> ENG005[ENG-005 Relocalizar]
  QA001[QA-001 Testes integração] --> ENG003[ENG-003 Fila]
  QA001 --> PERF001[PERF-001 Progresso]
  DB001[DB-001 Migrations] --> DB002[DB-002 Transações/backup]
  ENG001 --> QA003[QA-003 E2E]
  ENG002 --> QA003
  DEVOPS001[DEVOPS-001 CI] --> QA003
```

| Tipo | Relações |
|---|---|
| Bloqueadoras | SEC-002 e ENG-001 bloqueiam DEVOPS-002; DB-001 bloqueia mudanças não aditivas de schema; ENG-001/ENG-002/DEVOPS-001 bloqueiam QA-003 |
| Técnicas | SEC-001 define validadores reutilizados por ENG-002/ENG-005/ENG-009; QA-001 recomendado antes de ENG-003 e PERF-001 |
| Infraestrutura | DEVOPS-001 precisa de ffmpeg no runner |
| Independentes | ENG-001, ENG-006, ENG-007, ENG-008, SEC-003, SEC-004, OBS-001, DOC-001 |

**Ordem recomendada:** ENG-001 → DEVOPS-001 → ENG-002 → ENG-003 (+QA-001 parcial) → ENG-009 → ENG-006 → SEC-001 → SEC-004 → SEC-003 → SEC-002 → DB-002 → DEVOPS-002 → demais P2 → P3 → P4.

---

## 7. Dívida técnica

| Problema | Origem | Impacto | Risco de manutenção | Custo de postergar | Estratégia |
|---|---|---|---|---|---|
| ~~Config Tailwind com caminhos antigos~~ | Reorganização para `apps/desktop` sem atualizar config | UI sem layout | — | — | Resolvida (ENG-001) |
| Sem migrations | Schema inicial simples | Impede evoluir modelo | Alto | Cresce a cada nova tabela/coluna | DB-001 |
| Sem transações/FKs | sql.js + simplicidade inicial | Estado parcial em falhas | Médio | Médio | DB-002 |
| Persistência por export completo a cada 500 ms | ADR-003 | Custo O(tamanho do banco) | Médio | Cresce com histórico | PERF-001 (mitiga); reavaliar ADR-003 se necessário |
| IPC sem camada de validação | Foco em funcionalidade | Superfície de ataque | Médio | Cresce com cada canal | SEC-001 |
| Configurações "fantasma" | Campos criados antes da implementação | Promessa falsa ao usuário | Baixo | Baixo | ENG-004 |
| Código morto e duplicação | Iterações rápidas | Confusão para manutenção/IA | Baixo | Baixo | ENG-007 |
| `@core/paths` acoplado a `electron.app` | Conveniência | Dificulta testes de storage/jobs | Médio | Médio | QA-001 (injeção) |
| Renderer recarrega listas inteiras | Simplicidade | Performance em lotes | Baixo | Médio | PERF-001 |
| Componentes grandes (`Timeline`, `ExportDialog`, `ClipsPanel`) | Crescimento orgânico | Revisão difícil | Médio | Médio | Extrair subcomponentes ao tocar (STANDARDS §4.4) |
| Sem lint/format | Setup inicial | Estilo inconsistente com o tempo | Baixo | Baixo | QA-002 |
| Docs de usuário divergentes | Documentação escrita antes/fora do código | Usuário/IA enganados | Médio | Médio | DOC-001 |

---

## 8. Melhorias concluídas

| ID | Título | Data | Evidência (PR/commit, testes, verificação manual) |
|---|---|---|---|
| ENG-001 | Corrigir `content` do Tailwind | 2026-12-19 | commit `e231bc7` (`tailwind.config.js`); `npm run build` com classes utilitárias no CSS (12,3 kB → 26,8 kB); `npm run typecheck` ok; `npm test` 48/48; verificação visual em `npm run dev` confirmada pelo responsável |
| DEVOPS-001 | CI com typecheck e testes | 2026-12-20 | commits `aefa7e0` (`.github/workflows/ci.yml`) e `637f014`; runs verdes `50567731196` (aefa7e0, 1m32s) e do commit `637f014` no PR #1; typecheck, 48/48 testes, build e `npm audit --omit=dev` no runner; ruleset 30020823 exigindo `typecheck · test · build` em `main`/`development` |
| ENG-002 | Drag & drop com `webUtils.getPathForFile` | 2026-12-20 | preload expõe `getPathForFile` (via `webUtils`); `LibraryView` (drop) e `EditorView` (input) deixam de usar `File.path`; `npm run typecheck` ok; `npm test` 48/48; `npm run build` ok; teste manual (2 vídeos + 1 `.txt` → 2 importados, 1 ignorado com motivo) confirmado pelo responsável |

Regra: um item só entra aqui com (1) referência de commit/PR, (2) saída de `npm run typecheck` e `npm test`, (3) validação dos critérios de aceite do item, incluindo verificação manual quando o critério for de UI.

---

## 9. Itens descartados

| ID | Proposta | Motivo | Alternativa adotada | Impacto |
|---|---|---|---|---|
| — | — | — | — | — |

Observação (não é item descartado, é decisão vigente): migrar para `better-sqlite3` não é proposto; ADR-003 permanece. Reavaliar apenas se PERF-001 não for suficiente.

---

## 10. Critérios de evolução

| Dimensão | Indicador | Estado em 2026-12-19 | Como medir |
|---|---|---|---|
| Vulnerabilidades | `npm audit` high+critical (total / no artefato) | 14 / Electron desatualizado | `npm audit`, `npm audit --omit=dev`, versão do Electron vs. suportadas |
| Segurança IPC | Handlers com validação / total | 0 / 39 | revisão de `ipc.ts` |
| Dívida técnica | Itens abertos P1 / P2 | 4 / 12 (ENG-001, DEVOPS-001 e ENG-002 concluídos) | este documento |
| Testes | Testes passando; módulos de main com teste de integração | 48/48; 0 de {job-manager, storage, preview} | `npm test`; `tests/integration` |
| Confiabilidade | Procedimento E2E manual passa integralmente | não executado nesta revisão | `tests/e2e/README.md` |
| Performance | Tempo de exportação fast/precise (benchmark) e escritas do banco por minuto com 8 jobs | não medido | `scripts/benchmark.sh`; instrumentação de PERF-001 |
| Manutenibilidade | Typecheck limpo; código morto conhecido | limpo; ~10 símbolos | `npm run typecheck`; PROJECT_CONTEXT §13.4 |
| Cobertura documental | Divergências conhecidas docs×código | 7 (DOC-001) | revisão a cada release |
| Estabilidade operacional | Pacote validado; CI verde nos últimos N merges | não / CI verde no PR #1 (2 execuções); check obrigatório em `main`/`development` | DEVOPS-001, DEVOPS-002 |

Cobertura percentual de linhas não é usada como meta até existir medição configurada; não deve substituir os critérios acima.
