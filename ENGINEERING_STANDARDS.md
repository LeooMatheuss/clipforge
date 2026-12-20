# ENGINEERING_STANDARDS.md — ClipForge

> Referência **normativa** de engenharia: *como* este software deve ser desenvolvido e mantido.
> Descrição do sistema atual → [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).
> Problemas, melhorias e prioridades → [TECHNICAL_ROADMAP.md](TECHNICAL_ROADMAP.md).
>
> Última revisão: 2026-12-19 · baseada no commit `8fa8995` (branches `main` e `development` idênticas).

As palavras **DEVE / NÃO DEVE** indicam regra obrigatória; **DEVERIA** indica recomendação forte,
cuja exceção precisa de justificativa registrada no PR; **PODE** indica opção.

Quando uma regra deste documento ainda **não é cumprida pelo código atual**, isso está marcado com
`⚠ divergência` e o item correspondente do roadmap. Código novo DEVE seguir a regra; código antigo é
corrigido pelo item do roadmap, não por refatorações oportunistas.

---

## 1. Introdução

### 1.1 Objetivo e escopo
Padronizar desenvolvimento, revisão, segurança, testes e documentação do ClipForge — aplicativo
desktop Electron (Linux) que recorta e exporta vídeos em lote localmente via FFmpeg.

Aplica-se a todo o conteúdo do repositório: `apps/desktop/*`, `packages/*`, `services/*`,
`tests/*`, `scripts/*`, configurações de build e documentação.

### 1.2 Público-alvo
Desenvolvedores humanos, revisores e agentes de IA que implementem, corrijam ou evoluam o projeto.

### 1.3 Relação com os outros documentos

| Documento | Pergunta que responde | Natureza |
|---|---|---|
| `ENGINEERING_STANDARDS.md` | Como devemos desenvolver? | Normativa |
| `PROJECT_CONTEXT.md` | O que existe e como funciona hoje? | Descritiva |
| `TECHNICAL_ROADMAP.md` | O que precisa evoluir e em que ordem? | Planejamento |
| `docs/*.md`, `README.md` | Instalação, uso e visão para usuários | Documentação de produto |

Em caso de conflito entre documento e código, **o código é a verdade sobre o comportamento atual**;
a divergência DEVE ser sinalizada e registrada no roadmap (item `DOC-*` ou o item técnico afetado).

### 1.4 Princípios fundamentais
1. **Local e privado por padrão** — nenhuma operação de runtime depende de rede; nenhum dado do usuário sai da máquina.
2. **O arquivo original é intocável** — o app nunca modifica, move ou apaga vídeos de origem.
3. **Nada falso** — progresso, duração, metadados e estados vêm de dados reais (FFmpeg/FFprobe/SQLite), nunca de simulação.
4. **Precisão temporal** — tempo interno em microssegundos inteiros.
5. **Menor privilégio no renderer** — o renderer só acessa o que a bridge tipada expõe.
6. **Mudança incremental** — preferir alterações pequenas, testáveis e reversíveis.

---

## 2. Princípios de desenvolvimento

| Princípio | Aplicação concreta no ClipForge |
|---|---|
| Simplicidade (KISS) | Funções puras para lógica de domínio (`packages/timeline`, `packages/export-engine`); evitar abstrações sem segundo consumidor. |
| YAGNI | Não criar workspaces, camadas ou interfaces "para o futuro". Exceção existente e aceita: `services/ai-services/contracts.ts` (apenas tipos). |
| DRY com critério | Constantes compartilhadas entre main e renderer ficam em `@shared-types`. Duplicação ⚠ existente: lista de extensões em `apps/desktop/electron/ipc.ts` e `packages/core/paths.ts` — não ampliar; consolidar quando tocar o código. |
| Coesão / SRP | Cada `packages/*` tem uma responsabilidade (ver §3.2). Código que mistura UI e regra de negócio DEVERIA mover a regra para `@timeline` ou `@export-engine`. |
| Baixo acoplamento | Renderer nunca importa módulos Node; main nunca importa React. |
| SOLID | Usar onde reduz acoplamento real (ex.: contratos de serviços); não criar hierarquias de classes sem necessidade — o padrão do projeto é módulo de funções + singletons pontuais (`jobManager`). |
| Compatibilidade | Mudanças em `ExportSettings`, `AppSettings` e no schema SQLite DEVEM ser retrocompatíveis com dados persistidos (ver §6). |
| Evolução incremental | Um PR = uma intenção. Refatorações separadas de mudanças de comportamento. |

Princípios são guias, não dogmas: exceções são permitidas com justificativa técnica escrita no PR.

---

## 3. Padrões de arquitetura

### 3.1 Arquitetura adotada
Electron com três contextos isolados (detalhes em PROJECT_CONTEXT §5):

```
renderer (React, sem Node) ──contextBridge──▶ preload ──ipcRenderer.invoke──▶ main (Node)
                                                                              ├─ packages/*
                                                                              └─ spawn(ffmpeg/ffprobe)
```

### 3.2 Módulos e responsabilidades

| Módulo (alias) | Responsabilidade | Pode depender de | NÃO pode depender de |
|---|---|---|---|
| `@shared-types` | Tipos, constantes e contrato IPC; conversões µs↔s | nada | qualquer outro módulo, Node, Electron |
| `@timeline` | Lógica pura de tempo, segmentos e parsers de análise | `@shared-types` | Node, Electron, React |
| `@core` | Caminhos de dados do app, sanitização de nomes, guarda de paths | `@shared-types`, Node, `electron.app` | React |
| `@export-engine` | Montar argv do FFmpeg (plano de exportação) — **puro** | `@shared-types`, `@core` (só `sanitizeFileName`) | `child_process`, fs, Electron |
| `@media-engine` | Executar ffprobe/ffmpeg, thumbnails, waveform, análise, servidor de preview | `@shared-types`, `@core`, `@timeline` | `@storage`, `@job-manager`, React |
| `@storage` | SQLite (sql.js) e repositórios | `@shared-types`, `@core` | `@media-engine`, Electron UI |
| `@job-manager` | Fila persistente, concorrência, estados de jobs | `@storage`, `@media-engine`, `@export-engine`, `@core` | Electron (`BrowserWindow`, `ipcMain`) |
| `@hardware-manager` | Informações de CPU/RAM/encoders/binários | `@media-engine` | `@storage` |
| `apps/desktop/electron` | Bootstrap, janela, handlers IPC, settings | todos os pacotes de main | React |
| `apps/desktop/preload` | Bridge tipada (`window.clipforge`) | `@shared-types`, `electron` (`contextBridge`, `ipcRenderer`) | Node fs/child_process |
| `apps/desktop/renderer` | UI React + estado zustand | `@shared-types`, `@timeline`, tipo `ClipForgeApi` do preload | Node, Electron, `@storage`, `@media-engine`, `@export-engine`, `@core` |
| `services/ai-services` | Contratos de serviços futuros (apenas tipos) | nada | — |

Regras de dependência:
- **DEVE** haver apenas dependências na direção da tabela; ciclos são proibidos.
- O `tsconfig.web.json` só inclui `@shared-types`, `@timeline` e `@preload` — isso é a fronteira do renderer e **NÃO DEVE** ser ampliado para módulos que usam Node.
- Novos aliases `@x` DEVEM ser registrados nos **três** lugares: `electron.vite.config.ts`, `vitest.config.ts` e `tsconfig.node.json` (e `tsconfig.web.json` se usados no renderer).

### 3.3 Comunicação interna
- Renderer → main: **somente** via métodos de `window.clipforge` (`apps/desktop/preload/index.ts`), que chamam `ipcRenderer.invoke` com nomes de canal de `IPC` (`packages/shared-types/ipc.ts`).
- Main → renderer: somente o canal push `jobs:event` (`JobEvent`).
- Todo canal novo DEVE: (1) ter nome em `IPC`, (2) handler em `ipc.ts`, (3) método tipado no preload, (4) validação de argumentos no handler (§5.2).
- **NÃO DEVE** ser exposto `ipcRenderer` genérico, `send` arbitrário, nem caminhos de execução de comandos ao renderer.

### 3.4 Gerenciamento de estado
- Estado de UI: store única zustand (`renderer/src/store.ts`). Estado local de componente via `useState` quando não compartilhado.
- Estado persistente: somente no main (SQLite). O renderer é **cache** do estado do main e DEVE recarregar via API após mutações.
- Segmentos: o renderer edita em memória e persiste com `saveSegments` (substituição total por projeto).

### 3.5 Integrações externas
- A única integração externa é com os **binários do sistema** `ffmpeg`/`ffprobe` (resolvidos por `@media-engine/bin`).
- **NÃO DEVE** ser introduzida dependência de rede em runtime (APIs, CDNs, fontes remotas, telemetria) sem decisão arquitetural registrada (PROJECT_CONTEXT §12) e aprovação explícita.

### 3.6 Tratamento de falhas
- Funções que analisam mídia DEVEM retornar resultado tipado de falha em vez de lançar quando a falha é esperada (padrão de `probeFile`: `valid=false` + `error`).
- Processos FFmpeg DEVEM ter caminho de cancelamento (`RunHandle.cancel`) e de erro (`done` com `code` e `stderrTail`).
- Falha de um job NÃO DEVE parar a fila; DEVE ser registrada no job (`status='failed'`, `error`).
- Saídas parciais DEVEM ser removidas em falha/cancelamento.
- `catch {}` silencioso só é aceito para operações *best-effort* (cache, `.srt`, limpeza) e DEVE ter comentário dizendo isso.

### 3.7 O que é proibido arquiteturalmente (sem decisão registrada e autorização)
- Introduzir novo framework de UI, gerenciador de estado, ORM, banco de dados ou bundler.
- Introduzir módulos nativos Node (motivo da escolha do sql.js — ADR-003).
- Habilitar `nodeIntegration`, desabilitar `contextIsolation`, `sandbox` ou `webSecurity`.
- Executar FFmpeg/qualquer binário via shell (`exec`, `shell: true`) ou com argumentos concatenados em string.
- Ler/servir arquivos arbitrários via servidor de mídia sem registro explícito de token.
- Embarcar ou baixar binários FFmpeg sem decisão registrada (licenciamento e tamanho).

---

## 4. Padrões de código

### 4.1 Linguagem e tipagem
- TypeScript `strict: true` em ambos os projetos (`tsconfig.node.json`, `tsconfig.web.json`). **NÃO DEVE** ser relaxado.
- `npm run typecheck` DEVE passar sem erros antes de qualquer merge.
- `any` é proibido; usar `unknown` + estreitamento. Casts (`as`) só na borda de dados não tipados (linhas do SQLite, JSON do ffprobe, payloads IPC após validação).
- Tempo: usar o tipo `Microseconds` e as funções `secondsToUs`/`usToSeconds`. Conversão para segundos **somente** nas bordas (argv FFmpeg, `<video>.currentTime`, exibição). Literais em µs DEVEM usar separador (`1_000_000`).

### 4.2 Nomenclatura

| Elemento | Convenção | Exemplo real |
|---|---|---|
| Componentes React / arquivos | PascalCase | `ExportDialog.tsx` |
| Módulos não-React | camelCase | `jobManager.ts`, `exportPlan.ts` |
| Funções/variáveis | camelCase, verbo para funções | `buildExportPlan`, `probeFile` |
| Tipos/interfaces | PascalCase, sem prefixo `I` | `ExportJob`, `MediaInfo` |
| Constantes de módulo | UPPER_SNAKE | `MAX_IMPORT_BATCH`, `MIN_SEGMENT_US` |
| Canais IPC | `dominio:acao-kebab` | `jobs:cancel-all` |
| Campos de tempo | sufixo de unidade | `startUs`, `durationSec`, `cacheMaxMb` |
| Colunas SQL | snake_case | `start_us`, `created_at` |

### 4.3 Idioma
- Textos de UI, mensagens de erro ao usuário, comentários e documentação: **português (pt-BR)**, que é o padrão atual.
- Identificadores de código: inglês.
- Mensagens de commit: ver §9.2.

### 4.4 Organização de funções e componentes
- Funções puras e testáveis em `packages/*`; componentes React finos que chamam essas funções.
- Funções DEVERIAM ter até ~60 linhas; acima disso, extrair etapas nomeadas. Componentes acima de ~300 linhas (`Timeline.tsx`, `ExportDialog.tsx`) NÃO DEVEM crescer mais sem extração de subcomponentes.
- Classes apenas quando houver estado de vida longa com eventos (padrão `JobManager extends EventEmitter`).
- Exportar singletons somente para serviços de processo único (`jobManager`).

### 4.5 Comentários e documentação de código
- Todo módulo de `packages/*` DEVE ter comentário de cabeçalho dizendo responsabilidade e invariantes (padrão já seguido).
- Funções exportadas DEVEM ter JSDoc de uma linha quando o nome não bastar.
- Comentários explicam **por quê**, não o quê. Comentário que contradiz o código é bug (ex. ⚠ `before-quit` em `apps/desktop/electron/index.ts` — ver ENG-003).

### 4.6 Erros e validação
- Mensagens de erro ao usuário em pt-BR, acionáveis e sem stack trace.
- Erros do FFmpeg DEVEM ser resumidos (`extractFfmpegError`) — nunca exibir stderr completo.
- Entradas vindas do renderer são **não confiáveis** e DEVEM ser validadas no main (§5.2).
- Entradas numéricas de UI (CRF, resolução, bitrate, volume, concorrência) DEVEM ter limites aplicados no main, não só no `<input min/max>`.

### 4.7 Configuração
- Configurações do usuário: `AppSettings` persistido na tabela `settings` sob a chave `app` (`apps/desktop/electron/settings.ts`). Toda nova configuração DEVE: ter default em `getEffectiveSettings`, ser consumida de fato pelo código (⚠ divergência: várias não são — ENG-004) e aceitar ausência no dado persistido.
- Variáveis de ambiente suportadas: apenas `CLIPFORGE_FFMPEG`, `CLIPFORGE_FFPROBE` (e `ELECTRON_RENDERER_URL`, injetada pelo electron-vite em dev). Nova variável DEVE ser documentada em PROJECT_CONTEXT §10.

### 4.8 Dependências
- Antes de adicionar dependência: justificar no PR (problema, alternativas, tamanho, licença, manutenção, CVEs).
- Pacotes usados somente no build/renderer bundle ficam em `devDependencies` (padrão atual: React, lucide). Pacotes carregados pelo main em runtime ficam em `dependencies` (`sql.js`, `zustand`).
- `package-lock.json` DEVE ser versionado e atualizado no mesmo commit da mudança de dependência.
- Dependências não usadas DEVEM ser removidas (⚠ `@types/better-sqlite3` — ENG-007).

### 4.9 Ferramentas de qualidade
| Ferramenta | Estado | Comando |
|---|---|---|
| TypeScript (strict) | ✅ configurado | `npm run typecheck` |
| Vitest | ✅ configurado | `npm test`, `npm run test:media` |
| ESLint | ❌ não configurado (há comentários `eslint-disable` órfãos) | — (QA-002) |
| Prettier/formatter | ❌ não configurado | — (QA-002) |

Até QA-002 ser concluído, seguir o estilo existente: 2 espaços, aspas simples, sem ponto e vírgula, largura ~100–120 colunas.

---

## 5. Padrões de segurança

### 5.1 Modelo de ameaças (resumo)
App desktop local, monousuário, sem rede, sem autenticação. Principais vetores:
1. **Conteúdo malicioso no renderer** (XSS via nome de arquivo/metadado, dependência comprometida) tentando abusar da bridge IPC.
2. **Arquivos de mídia malformados** explorando FFmpeg/ffprobe.
3. **Outros processos/sites locais** acessando o servidor HTTP de loopback.
4. **Cadeia de suprimentos** (npm, Electron desatualizado).

### 5.2 Fronteira IPC (regra mais importante)
- Todo handler `ipcMain.handle` DEVE validar tipo, formato e limites dos argumentos antes de usá-los. ⚠ divergência: hoje nenhum handler valida (SEC-001).
- Handlers que recebem **caminhos** do renderer DEVEM restringir a: (a) caminhos já registrados no banco (mídias, outputs de jobs), ou (b) caminhos obtidos por diálogo nativo no próprio main. ⚠ `export:open-path`, `media:probe`, `media:exists`, `media:import-paths` aceitam qualquer caminho (SEC-001).
- `shell.openPath` executa a ação padrão do SO para o arquivo — NÃO DEVE receber caminho arbitrário do renderer. Preferir `shell.showItemInFolder` com caminho validado.
- `shell.openExternal` somente para `https://` (padrão atual em `setWindowOpenHandler`).
- Não expor métodos sem consumidor na UI (superfície mínima).
- Identificadores (`projectId`, `mediaId`, `jobId`) DEVEM ser verificados quanto à existência antes de mutações.

### 5.3 Configuração do Electron (obrigatória)
`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, CSP no `index.html` sem `unsafe-eval` e com `script-src 'self'`. Novas janelas: negadas (`setWindowOpenHandler → deny`). Navegação para fora do app DEVERIA ser bloqueada via `will-navigate` (SEC-005). Electron DEVE estar em versão suportada pelo upstream (⚠ Electron 33 — SEC-002).

### 5.4 Execução de processos
- Somente `spawn`/`execFile` com array de argumentos; nunca shell.
- Caminho de entrada do usuário sempre como argumento isolado após `-i`. Valores numéricos interpolados em expressões de filtro (`-vf`, `-af`) DEVEM ser números validados (nunca string vinda do renderer).
- Processos longos DEVEM ter cancelamento e/ou timeout.

### 5.5 Sistema de arquivos
- Nomes gerados DEVEM passar por `sanitizeFileName`; destinos por `uniqueOutputPath` (não sobrescrever).
- Caches DEVEM ficar sob `userData/cache`; usar `isInside` ao derivar caminhos de cache a partir de entradas.
- Arquivos de origem: somente leitura. Nenhuma função DEVE escrever, mover ou apagar fora de: diretório de saída escolhido pelo usuário, `userData`.
- Escritas de arquivos de estado DEVEM ser atômicas (`.tmp` + `rename`, padrão de `flushDb`).

### 5.6 Servidor de mídia local
- Escutar **apenas** em `127.0.0.1`, porta efêmera.
- Servir somente arquivos registrados por token. Tokens DEVERIAM ser aleatórios por sessão e não derivados do caminho; CORS não DEVERIA ser `*` (SEC-003).
- Cabeçalho `Range` DEVE ser validado (start ≤ end < tamanho); respostas inválidas → `416` (SEC-004).

### 5.7 Segredos e credenciais
- O projeto **não usa segredos** em runtime. Se algum for introduzido (ex.: certificado de assinatura, token de publicação de release), ele **NÃO DEVE** ser versionado em hipótese alguma — usar secrets do CI.
- Proibido versionar: `.env*`, chaves (`*.pem`, `*.key`, `*.p12`), certificados de assinatura, bancos `clipforge.db`, vídeos de usuário, dumps de cache, logs.
- Se um segredo for commitado: considerar comprometido, revogar/rotacionar, e só então limpar histórico (com autorização explícita).

### 5.8 Privacidade e LGPD
- O app processa arquivos e metadados locais do usuário; não coleta nem transmite dados pessoais. Telemetria é travada em `false` (`saveSettings`) e NÃO DEVE ser ativada.
- Logs e mensagens de erro NÃO DEVEM ser enviados a lugar algum; caminhos de arquivos podem conter nomes pessoais — tratar logs como dados do usuário (permanecem locais).
- Qualquer funcionalidade futura que envie dados para fora da máquina (ex.: IA remota) exige: decisão registrada, opt-in explícito, aviso claro na UI e avaliação de LGPD (base legal, finalidade, retenção).

### 5.9 Dependências e cadeia de suprimentos
- `npm audit` DEVE ser executado a cada mudança de dependência; vulnerabilidades *high/critical* em pacotes que chegam ao artefato distribuído (Electron, sql.js, dependências do main) bloqueiam release.
- Estado atual: `npm audit --omit=dev` = 0; `npm audit` total = 27 (5 críticas), concentradas em toolchain e no próprio `electron` (SEC-002).

---

## 6. Banco de dados

### 6.1 Tecnologia
SQLite via **sql.js (WASM)**, carregado em memória e persistido em `userData/clipforge.db` (ADR-003). Implicações obrigatórias de conhecer:
- Todo o banco vive em memória; persistência = `db.export()` do arquivo inteiro, debounced 500 ms (`scheduleSave`) e no `closeDb`.
- `PRAGMA journal_mode=WAL` é inócuo neste modelo e não deve ser tomado como garantia de durabilidade.
- Não há acesso concorrente: um único processo (main) usa o banco.

### 6.2 Modelagem e nomenclatura
- Tabelas no plural, snake_case; PK `id TEXT` (UUID v4 via `randomUUID`, exceto `media`, cujo id é hash estável — ver PROJECT_CONTEXT §8).
- Tempos de mídia em `INTEGER` µs com sufixo `_us`; timestamps de sistema em `INTEGER` ms epoch com sufixo `_at`.
- Estruturas complexas como JSON em colunas `*_json` (`info_json`, `settings_json`, `value_json`). Campos usados em filtro/ordenação DEVEM ser colunas próprias, não JSON.
- Booleanos como `INTEGER` 0/1.

### 6.3 Constraints e integridade
- Hoje não há `FOREIGN KEY`; a integridade referencial é mantida em código (`deleteProject` apaga jobs, segments, media). Qualquer nova exclusão em cascata DEVE ser feita em código **dentro de transação** até que FKs sejam introduzidas por migração (DB-001).
- Novas colunas obrigatórias DEVEM ter `DEFAULT` para compatibilidade com bancos existentes.

### 6.4 Migrations
- ⚠ Não existe versionamento de schema (`CREATE TABLE IF NOT EXISTS` apenas). Até DB-001: qualquer alteração de schema DEVE ser aditiva (nova tabela/coluna com default) e idempotente.
- Após DB-001: toda mudança via migração numerada, registrada em `PRAGMA user_version`, idempotente, testada contra um banco da versão anterior.
- Migrações destrutivas exigem backup prévio do arquivo e autorização explícita.

### 6.5 Transações e consultas
- Operações com mais de uma escrita (ex.: `saveSegments`, `deleteProject`) DEVERIAM usar `BEGIN`/`COMMIT`/`ROLLBACK` (DB-002).
- SQL **sempre** parametrizado (`?`). Interpolação só de identificadores fixos do código (padrão de `updateJob`).
- Consultas de listagem DEVEM ter limite (padrão: `listJobs(limit=500)`); paginação DEVE ser adicionada quando a UI exibir histórico além do limite.

### 6.6 Backup, recuperação e retenção
- Escrita atômica `.tmp` + `rename` é obrigatória (já implementada).
- Bancos corrompidos não DEVEM impedir a abertura do app sem oferecer recuperação (⚠ hoje `openDb` lança — DB-002).
- Retenção: jobs finalizados permanecem até o usuário usar "Limpar"/"Remover"; caches (`thumbs`, `waveform`, `preview`) DEVEM respeitar `cacheMaxMb` (⚠ não aplicado — ENG-004).

---

## 7. APIs e integrações

O ClipForge não expõe API de rede. "API" aqui = **contrato IPC** (`window.clipforge`) e o servidor de mídia local.

| Tema | Padrão |
|---|---|
| Endpoints (canais) | `dominio:acao` em `IPC`; domínios atuais: `media`, `project`, `jobs`, `export`, `settings`, `sys`. |
| Contrato | Assinatura tipada no preload é a fonte da verdade; tipos de payload em `@shared-types`. |
| Versionamento | Não há versionamento: main, preload e renderer são empacotados juntos. Mudanças quebradas são permitidas desde que os três sejam alterados no mesmo commit. |
| Validação | Obrigatória no main (§5.2). |
| Autenticação/autorização | Não aplicável (app monousuário); a autorização equivale às restrições de caminho/ID de §5.2. |
| Paginação | Limites fixos em listagens; adicionar `limit/offset` quando necessário. |
| Rate limiting | Não aplicável a IPC; operações caras (probe em lote, análise) DEVEM ter limites de lote (`MAX_IMPORT_BATCH = 100`) e concorrência. |
| Erros | Handlers DEVEM retornar resultado tipado (`{ error }` ou `valid=false`) para falhas esperadas; exceções propagam como rejeição de `invoke` e DEVEM ser tratadas na UI. |
| Idempotência | `enqueueSegments` NÃO é idempotente (cada chamada cria jobs). Ações de UI que enfileiram DEVEM desabilitar o botão durante a chamada (padrão `busy` do `ExportDialog`). |
| Eventos push | Somente `jobs:event`. Novos eventos DEVEM ter payload mínimo; o renderer DEVERIA aplicar deltas em vez de recarregar listas (PERF-001). |
| Webhooks | Não aplicável. |
| Documentação | Todo canal novo DEVE ser listado em PROJECT_CONTEXT §9. |

FFmpeg/FFprobe: argumentos DEVEM ser compatíveis com FFmpeg ≥ 4.x (requisito documentado). Uso de filtro/opção nova DEVE ser coberto por teste em `tests/media`.

---

## 8. Testes e qualidade

### 8.1 Pirâmide e localização

| Tipo | Local | Ferramenta | Estado |
|---|---|---|---|
| Unitário (lógica pura) | `tests/unit/*.test.ts` | Vitest (env `node`) | ✅ 42 testes |
| Integração com FFmpeg real | `tests/media/*.test.ts` | Vitest + ffmpeg/ffprobe do sistema | ✅ 6 testes |
| Integração entre pacotes (storage, job-manager) | `tests/integration/` | Vitest | ❌ vazio (QA-001) |
| E2E (UI Electron) | `tests/e2e/` | manual; Playwright planejado | ⚠ apenas procedimento manual (QA-003) |
| Segurança | — | revisão + testes de validação IPC | ❌ (SEC-001) |
| Carga/performance | `scripts/benchmark.sh` | ffmpeg direto | ⚠ manual, não mede o app |

### 8.2 Regras
- Toda função nova em `@timeline`, `@export-engine`, `@core` DEVE ter teste unitário.
- Todo bug corrigido DEVE ganhar teste de regressão quando testável sem UI.
- Mudanças no argv do FFmpeg DEVEM ter teste unitário do plano **e**, se alteram o resultado do arquivo, teste em `tests/media` validando a saída com `probeFile`.
- Testes de mídia geram insumos sintéticos (`lavfi testsrc/sine`) em diretório temporário e o removem; **nunca** versionar vídeos de teste nem usar arquivos do usuário.
- Mocks: preferir funções puras + dados de exemplo; mockar `electron` apenas quando testar módulos que importam `app` (hoje `@core/paths` importa `electron` — testes atuais só usam funções que não dependem de `app`).
- Timeout padrão de teste: 90 s (`vitest.config.ts`).

### 8.3 Critérios mínimos de aprovação (gate de merge)
1. `npm run typecheck` sem erros.
2. `npm test` 100% verde (requer ffmpeg/ffprobe instalados).
3. Nenhum teste removido/desabilitado sem justificativa no PR.
4. Para mudanças de UI: procedimento de `tests/e2e/README.md` executado manualmente e declarado no PR.

Cobertura percentual **não** é critério enquanto não houver medição configurada; o critério é "lógica nova tem teste".

---

## 9. Git e GitHub

### 9.1 Branches
Estado observado: `main` e `development` (remoto `origin` no GitHub), atualmente idênticas, um único commit.

| Branch | Uso |
|---|---|
| `main` | Estável; somente merges de `development` ou hotfix. Releases são tags em `main`. |
| `development` | Integração contínua do trabalho. |
| `feat/<slug>`, `fix/<slug>`, `docs/<slug>`, `chore/<slug>`, `sec/<slug>` | Trabalho, a partir de `development`. |

Proteção de branches (GitHub, ruleset `CI obrigatório (main, development)` desde 2026-12-20): `main` e `development` exigem o check `typecheck · test · build` verde. Isso também bloqueia push direto de commits sem o check; o fluxo é sempre via PR. Exigir revisão de PR ainda não está configurado (recomendação).

### 9.2 Commits
- Convenção: **Conventional Commits** — `tipo(escopo): descrição` com tipos `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `chore`, `build`, `ci`, `sec`. Escopo = módulo (`job-manager`, `export-engine`, `renderer`, `ipc`…).
- Descrição em pt-BR, imperativo, ≤ 72 caracteres. Corpo explica motivação e referencia o item do roadmap (`Refs: ENG-003`).
- Um commit = uma mudança coerente que compila e passa nos testes.
- O commit inicial existente não segue a convenção; a regra vale daqui em diante.

### 9.3 Pull requests e code review
- PR descreve: problema, solução, item do roadmap, riscos, como foi testado, documentos atualizados.
- Revisor verifica a checklist de conformidade (§15).
- PRs que tocam `ipc.ts`, `preload/index.ts`, `preview.ts`, `index.ts` (webPreferences) ou CSP exigem revisão de segurança explícita.

### 9.4 Versionamento e releases
- SemVer em `package.json` (`0.1.0` atual — pré-1.0: mudanças incompatíveis permitidas em minor).
- Tag `vX.Y.Z` em `main`; release com artefatos AppImage/.deb gerados por `npm run package` (saída em `release/`).
- Histórico de alterações: manter `CHANGELOG.md` a partir da primeira release (inexistente hoje).

### 9.5 Arquivos que não devem ser versionados
Já no `.gitignore`: `node_modules/`, `out/`, `dist/`, `release/`, `*.log`, `.DS_Store`, `coverage/`, `*.tsbuildinfo`.
DEVERIAM ser adicionados: `.env*`, `*.db`, `*.db.tmp`, `*.pem`, `*.key`, `*.p12`, mídias de teste geradas (`*.mp4` fora de fixtures aprovadas).

### 9.6 Publicação
Antes de publicar release ou tornar o repositório público: checklist §15 + `npm audit` + revisão de que nenhum arquivo do usuário, banco ou cache foi incluído. Reescrita de histórico (force push, rebase de branches publicadas) somente com autorização explícita.

---

## 10. Infraestrutura e DevOps

| Tema | Padrão / estado |
|---|---|
| Ambientes | `dev` (`npm run dev`, hot reload, `ELECTRON_RENDERER_URL`), `preview` (`npm start` = build local), `pacote` (`npm run package`). Não há staging/produção de servidor. |
| Docker | Não utilizado e não necessário (app desktop). NÃO introduzir sem justificativa. |
| Variáveis de ambiente | `CLIPFORGE_FFMPEG`, `CLIPFORGE_FFPROBE` (opcionais). Nenhum `.env`. |
| Requisitos | Node 20+ (documentado; testado nesta revisão com Node 22), ffmpeg/ffprobe no sistema. DEVERIA existir `engines` no `package.json` e `.nvmrc` (QA-002). |
| Build | `electron-vite build` → `out/main`, `out/preload`, `out/renderer`. |
| Empacotamento | `electron-builder` (Linux: AppImage + deb, `asar: true`, saída `release/`). ⚠ O `.deb` não declara dependência de `ffmpeg`; empacotamento não validado nesta revisão (DEVOPS-002). |
| CI/CD | `.github/workflows/ci.yml` (GitHub Actions) em PR e push para `main`/`development`: Ubuntu 24.04, Node 22, ffmpeg via apt, `npm ci`, typecheck, testes, build, `npm audit --omit=dev --audit-level=high`. Alterar o workflow exige PR próprio. Não há CD (releases são manuais). |
| Health checks | Não aplicável a serviço; o equivalente é a tela de Configurações mostrar ffmpeg resolvido/versão (`getHardwareInfo`). Falta aviso proativo quando ffmpeg está ausente. |
| Backup | Dados do usuário em `~/.config/clipforge/` (Linux). Ver §6.6. |
| Gestão de configuração | Configurações do app no SQLite; configuração de build nos arquivos da raiz. |

---

## 11. Observabilidade

Estado atual: apenas `console.log` no main (ex.: recuperação de jobs) e erros resumidos gravados no próprio job. Não há arquivo de log, métricas ou tracing (OBS-001).

Padrões a seguir em código novo:
- Logs do main com prefixo de módulo: `[clipforge:<modulo>]` e nível (`debug|info|warn|error`).
- Após OBS-001: log estruturado (JSON por linha) em `userData/logs/`, com rotação e tamanho máximo.
- Correlação: usar `jobId` como identificador em toda mensagem relativa a job (equivalente a request-id).
- NÃO registrar conteúdo de mídia, nem dados além do necessário; caminhos de arquivo podem ser registrados localmente (nunca transmitidos).
- Erros de FFmpeg: registrar `code` + `stderrTail` completo no log local; mostrar ao usuário apenas o resumo.
- Métricas/tracing distribuído: não aplicável. Métricas úteis locais: tempo de exportação por modo, velocidade `speedX`, falhas por tipo.
- Auditoria: o histórico de jobs (tabela `jobs`) é o registro de auditoria de exportações.

---

## 12. Documentação técnica

| O quê | Onde |
|---|---|
| Visão de produto, instalação rápida | `README.md` |
| Instalação detalhada | `docs/INSTALL.md` |
| Uso | `docs/USAGE.md` |
| Arquitetura resumida para usuários/contribuidores | `docs/ARCHITECTURE.md` |
| Contexto técnico completo, fluxos, modelo de dados, ADRs | `PROJECT_CONTEXT.md` |
| Padrões | este arquivo |
| Problemas e plano | `TECHNICAL_ROADMAP.md` |
| Comportamento de módulo | cabeçalho do arquivo em `packages/*` |

Regras:
- Funcionalidade nova → atualizar README/USAGE (usuário) e PROJECT_CONTEXT §3 e §7 (técnico).
- Novo canal IPC/config/variável → PROJECT_CONTEXT §9/§10.
- Decisão arquitetural → nova ADR em PROJECT_CONTEXT §12 (status `pendente` até aprovação).
- Documentação NÃO DEVE afirmar comportamento não confirmado no código; divergências conhecidas estão em DOC-001.

---

## 13. Fluxo obrigatório de desenvolvimento

1. **Compreender a demanda** — objetivo, critério de aceite, escopo.
2. **Consultar PROJECT_CONTEXT.md** — módulos e fluxos afetados, limitações.
3. **Consultar ENGINEERING_STANDARDS.md** — regras aplicáveis (§3, §5, §6 em especial).
4. **Consultar TECHNICAL_ROADMAP.md** — há item existente? dependências? conflito com trabalho planejado?
5. **Investigar os módulos envolvidos** no código (não confiar só na documentação).
6. **Plano de implementação** — obrigatório por escrito para mudanças estruturais, de segurança, de schema, de IPC ou de argv FFmpeg.
7. **Implementar incrementalmente** em branch própria.
8. **Testar** — `npm run typecheck`, `npm test`, testes novos.
9. **Validar segurança e regressões** — checklist §15; procedimento E2E manual se tocar UI.
10. **Atualizar documentação** — os três documentos + docs de usuário afetados.
11. **Revisar alterações** — diff completo, sem arquivos acidentais.
12. **Preparar commit/PR/release** conforme §9.

---

## 14. Regras específicas para agentes de IA

Obrigatórias para qualquer agente operando neste repositório:

1. Ler os três documentos de governança antes de tarefas relevantes; se divergirem do código, **investigar e sinalizar**, não assumir.
2. Não modificar arquitetura (§3), schema, contrato IPC, `webPreferences`, CSP ou dependências sem justificativa e **autorização explícita** do responsável.
3. Não remover funcionalidades existentes sem autorização.
4. Não reescrever módulos inteiros sem necessidade comprovada; preferir mudanças mínimas.
5. Não inventar requisitos; perguntar quando o comportamento desejado não estiver claro.
6. Não criar duplicações (verificar `@shared-types`, `@timeline`, `@core` antes de criar helpers).
7. Não ignorar, apagar ou enfraquecer testes existentes para fazê-los passar.
8. Não introduzir dependências sem avaliar impacto (§4.8) e registrar no PR.
9. Não expor informações sensíveis: nada de caminhos pessoais, e-mails, bancos ou mídias do usuário em commits, logs de PR ou documentação.
10. Não alterar configurações de empacotamento/distribuição (`electron-builder.yml`, `package.json` scripts) sem autorização.
11. Não considerar tarefa concluída sem executar `npm run typecheck` e `npm test` e relatar o resultado real.
12. Não fazer commit, push, tag ou reescrita de histórico sem pedido explícito.
13. Não marcar item do roadmap como concluído sem evidência de validação (§8 do roadmap).
14. Registrar desvios aprovados dos padrões na seção "Exceções aprovadas" abaixo.
15. Ao terminar: listar arquivos alterados, testes executados e itens do roadmap afetados.

### Exceções aprovadas
| Data | Regra | Exceção | Justificativa | Aprovado por |
|---|---|---|---|---|
| — | — | nenhuma registrada | — | — |

---

## 15. Critérios de conformidade

Uma mudança está conforme quando **todos** os itens aplicáveis são verdadeiros:

**Build e testes**
- [ ] `npm run typecheck` termina com código 0.
- [ ] `npm test` termina com código 0 (com ffmpeg/ffprobe instalados).
- [ ] Lógica nova em `packages/*` tem teste; bug corrigido tem teste de regressão (quando testável sem UI).

**Arquitetura**
- [ ] Nenhuma importação viola a tabela §3.2 (renderer não importa `@storage`, `@media-engine`, `@export-engine`, `@core`, `node:*`, `electron`).
- [ ] Novos aliases registrados nos três arquivos de configuração.
- [ ] Nenhuma dependência nova sem justificativa no PR.

**Segurança**
- [ ] `grep -rn "shell: true\|exec(" apps packages` não encontra execução via shell.
- [ ] Todo handler IPC novo/alterado valida argumentos; caminhos restritos conforme §5.2.
- [ ] `webPreferences` e CSP inalterados (ou alteração aprovada e registrada).
- [ ] Nenhum segredo, banco, mídia ou log adicionado ao Git (`git status`/`git diff --stat` revisados).

**Dados**
- [ ] Mudança de schema é aditiva e idempotente (ou migração versionada após DB-001).
- [ ] SQL parametrizado.
- [ ] Tempos em µs inteiros; conversão só nas bordas.

**Documentação**
- [ ] PROJECT_CONTEXT, roadmap e docs de usuário atualizados quando o comportamento mudou.
- [ ] Item do roadmap referenciado e com status atualizado.
