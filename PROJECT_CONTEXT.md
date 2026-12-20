# PROJECT_CONTEXT.md — ClipForge

> Referência **descritiva**: o que o ClipForge é e como funciona **hoje**, conforme o código.
> Padrões de desenvolvimento → [ENGINEERING_STANDARDS.md](ENGINEERING_STANDARDS.md).
> Problemas e plano de evolução → [TECHNICAL_ROADMAP.md](TECHNICAL_ROADMAP.md).
>
> Última revisão: 2026-12-19 · commit `8fa8995` · verificado com `npm run typecheck` (ok) e `npm test` (48/48 ok, Node 22.23, FFmpeg 8.0.1).

Legenda de confiança usada neste documento:
- **Verificado** — confirmado por teste automatizado executado nesta revisão.
- **Implementado** — presente no código e lido nesta revisão, sem execução da UI.
- **Não verificado / pendente de validação** — depende de execução manual da interface ou do pacote.

---

## 1. Identificação do projeto

| Campo | Valor |
|---|---|
| Nome | ClipForge (`clipforge` no npm, `app.clipforge` no electron-builder) |
| Descrição | Aplicativo desktop para recortar, segmentar e exportar vídeos em lote, 100% local, com FFmpeg |
| Objetivo | Extrair muitos trechos de vídeos longos de forma rápida e precisa, preservando qualidade |
| Problema resolvido | Editores completos são pesados para a tarefa "marcar N trechos e exportar todos"; ferramentas online exigem upload |
| Público-alvo | Criadores de Shorts/Reels/TikTok, editores de podcasts, entrevistas, lives e gravações longas, em Linux |
| Estágio | **Pré-release / MVP** — versão `0.1.0`, sem release publicada; repositório público; CI no GitHub Actions passando |
| Plataforma | Linux (Ubuntu 20.04+ documentado); empacotamento só para Linux |
| Licença | MIT |
| Repositório | GitHub (público desde 2026-12-19), branches `main` e `development` (idênticas nesta revisão) |

**Escopo:** importação, reprodução, marcação de trechos, sugestões automáticas (silêncio/cena), exportação em fila com várias opções de codificação, projetos persistentes.
**Fora de escopo:** edição multipista, efeitos, transições, títulos, composição, upload/publicação em redes, processamento em nuvem.

---

## 2. Visão geral do produto

**O que é:** um "clipador" — não um editor. O usuário abre vídeos, marca trechos (In/Out) na timeline e exporta todos os clipes de uma vez.

**Como funciona (resumo):**
1. O usuário importa vídeos; cada arquivo é validado com `ffprobe` e registrado no SQLite.
2. O vídeo é reproduzido no `<video>` do Chromium por um servidor HTTP local (loopback) com suporte a `Range`. Formatos não reproduzíveis recebem uma prévia H.264 transcodificada em cache.
3. A timeline mostra thumbnails e waveform gerados por FFmpeg; o usuário cria segmentos com microssegundos de precisão.
4. Na exportação, cada segmento vira um **job** persistido; o `JobManager` executa FFmpeg com concorrência configurável, lendo progresso real de `-progress pipe:1`.
5. O modo de corte é *fast* (stream copy, limitado a keyframes), *precise* (reencode frame-exato) ou *auto* (decide por clipe).

**Diferenciais declarados:** processamento local; múltiplos cortes por vídeo; stream copy quando possível; presets de aspecto para redes sociais; fila persistente com cancelamento; progresso real.

**Limitações conhecidas (resumo — detalhes em §13):** apenas Linux; depende de FFmpeg instalado no sistema; exporta apenas os clipes do vídeo aberto por vez; várias configurações de UI ainda sem efeito; importação por arrastar provavelmente quebrada (ENG-002).

---

## 3. Estado atual de desenvolvimento

### 3.1 Implementadas e verificadas (testes automatizados)
| Funcionalidade | Evidência |
|---|---|
| Probe de mídia (codec, dimensões, fps, áudio, duração, compatibilidade com browser) | `tests/media/ffmpeg.test.ts` |
| Detecção de arquivo corrompido | `tests/media/ffmpeg.test.ts` |
| Exportação stream copy (modo fast) gera arquivo válido | `tests/media/ffmpeg.test.ts` |
| Exportação precisa com duração exata e progresso real | `tests/media/ffmpeg.test.ts` |
| Crop 9:16 com dimensões corretas; remoção de áudio | `tests/media/ffmpeg.test.ts` |
| Decisão `canStreamCopy`, argv de fast/precise, filtros de escala/crop/volume, VP9/Opus em WEBM | `tests/unit/exportPlan.test.ts` |
| Template de nomes (`{name} {index} {src} {start} {end} {date}`) | `tests/unit/exportPlan.test.ts` |
| Sanitização de nomes, `isInside`, whitelist de extensões | `tests/unit/paths.test.ts` |
| Operações de segmento (criar, dividir, duplicar, unir, mover) | `tests/unit/segments.test.ts` |
| Formatação/parse de tempo | `tests/unit/time.test.ts` |
| Parsers de silêncio/cena/keyframes, inversão de silêncios, snap | `tests/unit/analysis.test.ts` |
| Estilização Tailwind da UI (corrigida em 2026-12-19, ENG-001) | CSS do build com classes utilitárias + layout confirmado visualmente em `npm run dev` (verificação manual) |

### 3.2 Implementadas, mas não verificadas (sem teste automatizado; requer execução da UI)
- Importação por diálogo de arquivos e de pasta (com subpastas), limite de 100 por lote, detecção de duplicado no mesmo projeto.
- Player: play/pause, ±1 s, ±5 s, passo de quadro (`1/fps`), velocidade 0.25×–4×, volume, mudo, tela cheia, loop do segmento selecionado.
- Prévia transcodificada para codecs não suportados (`ensurePlayablePreview`).
- Timeline: régua, zoom (10–600 px/s), thumbnails, waveform, arrastar playhead, marcadores In/Out e bordas de segmentos, snap opcional a keyframes.
- Painel de clipes: renomear, editar tempos (`HH:MM:SS.mmm`), dividir, unir, duplicar, reordenar, excluir; desfazer/refazer (pilha de 100, em memória, por sessão do editor).
- Sugestões de corte por silêncio (`silencedetect`) e por cena (`select=gt(scene,0.4)+showinfo`).
- Fila: iniciar, pausar (mata processos e marca `paused`), retomar, cancelar job/fila (remove arquivo parcial do job cancelado individualmente), reprocessar, remover, limpar finalizados; ETA calculado no renderer.
- Histórico de exportações; "mostrar na pasta".
- Projetos: criar, renomear, excluir (remove jobs/segmentos/mídias do projeto no banco, nunca os arquivos).
- Configurações: concorrência (1–8), intervalo de thumbnails, snap a keyframes, atalhos reconfiguráveis, painel de hardware/ffmpeg.
- Geração de `.srt` (uma legenda com o nome do clipe cobrindo toda a duração).
- Empacotamento AppImage/.deb (`npm run package`) — **não executado** nesta revisão.

### 3.3 Parcialmente implementadas ou com defeito identificado
| Funcionalidade | Situação real | Item |
|---|---|---|
| Importação por arrastar e soltar | Usa `File.path`, removido no Electron 32 (projeto usa 33.4.11). Provavelmente não importa nada. Confirmação manual pendente. | ENG-002 |
| Recuperação de jobs interrompidos | Funciona só após **queda** do processo. No encerramento normal, `before-quit` chama `cancelAll()`, que marca jobs em execução **e pendentes** como `cancelled`. Após queda, jobs voltam a `pending` mas a fila não inicia sozinha. | ENG-003 |
| Diretório padrão de exportação | Salvo nas configurações, mas o diálogo de exportação não o pré-preenche e o fallback do `JobManager` lê uma chave inexistente. | ENG-004 |
| Limite de cache, diretório de cache, idioma, tema | Persistidos, sem efeito no comportamento (sem i18n, sem poda de cache, caminhos fixos em `userData/cache`). | ENG-004 |
| Detecção de arquivo ausente / relocalização | A UI exibe aviso se `missing=true`, mas nada define esse campo; `relocateMedia` existe no main/preload sem botão na UI. | ENG-005 |
| Atalhos com Alt | Podem ser capturados em Configurações, mas o editor ignora Alt ao comparar → nunca disparam. | ENG-007 |
| Abrir vídeo da Biblioteca sem projeto | Cria projeto, mas a mídia fica na biblioteca global e some da lista do editor (leitura de código). | ENG-009 |
| Seleção de codec de áudio na conversão | Docs citam AAC/MP3/Opus; código usa AAC (ou Opus em WEBM). Não há MP3. | DOC-001 |

### 3.4 Planejadas (não implementadas)
Declaradas no `README.md` (roadmap do autor), **não aprovadas formalmente** como itens de engenharia:
- Transcrição local (whisper), busca por conteúdo, sugestão de melhores momentos, legendas reais — só existem **contratos de tipos** em `services/ai-services/contracts.ts`, não referenciados por nenhum código.
- Aceleração por GPU — encoders de hardware são **detectados** (`detectHwEncoders`) e exibidos, mas nunca usados na exportação.
- E2E automatizado (Playwright), workers remotos, versão web.

### 3.5 Descontinuadas
Nenhuma identificada. (Há código sem uso — ver §13.4.)

---

## 4. Stack tecnológica

Versões **instaladas** em `node_modules` nesta revisão (o `package.json` usa faixas `^`).

| Camada | Tecnologia | Versão | Observação |
|---|---|---|---|
| Runtime desktop | Electron | 33.4.11 | Fora da janela de suporte upstream em 2026-12 (SEC-002) |
| Linguagem | TypeScript | 5.9.3 | `strict` em main e renderer |
| UI | React / React DOM | 18.3.1 | |
| Estado UI | zustand | 4.5.7 | |
| Estilo | Tailwind CSS + PostCSS + autoprefixer | 3.4.19 | `content` aponta para `apps/desktop/renderer` (corrigido, ENG-001) |
| Ícones | lucide-react | 0.451.x | |
| Build | electron-vite + Vite | 2.3.0 / 5.4.21 | |
| Banco | sql.js (SQLite WASM) | 1.15.2 | Único pacote de runtime do main além de zustand |
| Testes | Vitest | 2.1.9 | env `node`, timeout 90 s |
| Empacotamento | electron-builder | 24.13.3 | AppImage + deb |
| Mídia | FFmpeg / FFprobe do sistema | não embarcados; testado com 8.0.1; docs pedem ≥ 4.x | |
| Node (dev) | Node.js | docs: 20+; testado com 22.23.5 | sem `engines`/`.nvmrc` |

Dependência declarada e **não usada**: `@types/better-sqlite3`.
Serviços externos: **nenhum** em runtime.

---

## 5. Arquitetura do sistema

### 5.1 Modelo
Aplicação Electron monolítica com processo principal (Node) concentrando persistência e processamento; renderer React isolado; bridge preload tipada. Os "pacotes" em `packages/*` são **módulos lógicos** resolvidos por alias `@nome` (não são workspaces npm) — ADR-007.

```mermaid
flowchart TB
  subgraph Renderer["Renderer (Chromium, sandbox, sem Node)"]
    UI[React components] --> Store[zustand store]
    Store --> API["window.clipforge (api.ts)"]
  end
  subgraph Preload["Preload (contextBridge)"]
    Bridge[api tipada → ipcRenderer.invoke]
  end
  subgraph Main["Main (Node.js)"]
    IPC[ipc.ts handlers] --> Repo["@storage (sql.js)"]
    IPC --> JM["@job-manager"]
    IPC --> ME["@media-engine"]
    IPC --> EP["@export-engine"]
    IPC --> HW["@hardware-manager"]
    JM --> EP
    JM --> ME
    JM --> Repo
    ME --> Preview[(HTTP 127.0.0.1:porta efêmera)]
  end
  API --> Bridge --> IPC
  JM -- "jobs:event" --> Bridge
  ME -- "spawn/execFile argv[]" --> FF[(ffmpeg / ffprobe do sistema)]
  Repo -- "export() debounced 500ms" --> DB[(userData/clipforge.db)]
  UI -- "<video>/<img> src" --> Preview
```

### 5.2 Módulos

| Módulo | Arquivos | Responsabilidade |
|---|---|---|
| `apps/desktop/electron` | `index.ts`, `ipc.ts`, `settings.ts` | Bootstrap (abre DB, inicia servidor de preview, registra IPC, recupera jobs, cria janela), handlers IPC, merge de configurações com defaults |
| `apps/desktop/preload` | `index.ts` | Expõe `window.clipforge` (`ClipForgeApi`) |
| `apps/desktop/renderer` | `src/App.tsx`, `store.ts`, `components/*` | 7 views: Início, Projetos, Biblioteca, Editor, Processamento, Histórico, Configurações |
| `@shared-types` | `types.ts`, `ipc.ts` | Tipos de domínio, defaults (`DEFAULT_EXPORT_SETTINGS`, `DEFAULT_SHORTCUTS`), nomes de canais IPC |
| `@core` | `paths.ts` | Diretórios (`userData`, cache, documentos), sanitização, whitelist, `isInside`, `uniqueOutputPath` |
| `@timeline` | `time.ts`, `segments.ts`, `analysis.ts` | Funções puras de tempo/segmentos/análise (usadas por main e renderer) |
| `@media-engine` | `bin.ts`, `ffprobe.ts`, `ffmpeg.ts`, `preview.ts`, `thumbnails.ts`, `waveform.ts`, `analysis.ts` | Resolução de binários, probe, runner com progresso/cancelamento, servidor HTTP de mídia, thumbnails, waveform, keyframes/cenas/silêncio |
| `@export-engine` | `exportPlan.ts` | Decide fast/precise e gera argv FFmpeg; expande template de nome |
| `@job-manager` | `jobManager.ts` | Fila persistente (singleton `jobManager`, `EventEmitter`) |
| `@storage` | `db.ts`, `repos.ts` | Ciclo de vida do sql.js, schema, helpers SQL, repositórios |
| `@hardware-manager` | `index.ts` | CPU, RAM, plataforma, encoders HW, caminhos e versão do ffmpeg |
| `services/ai-services` | `contracts.ts` | Interfaces futuras (sem uso) |

### 5.3 Pontos de entrada
- Main: `apps/desktop/electron/index.ts` (build: `out/main/index.js`, `package.json#main`).
- Preload: `apps/desktop/preload/index.ts` → `out/preload/index.js`.
- Renderer: `apps/desktop/renderer/index.html` → `src/main.tsx`.

### 5.4 Ciclo de vida do processo principal
1. `app.whenReady` → `openDb()` (carrega arquivo, aplica schema, converte jobs `processing/preparing` → `interrupted`).
2. `startPreviewServer()` (porta efêmera em 127.0.0.1).
3. `registerIpcHandlers()`.
4. `jobManager.recoverInterrupted()` (`interrupted` → `pending`, sem iniciar a fila).
5. `createWindow()` (aplica concorrência das configurações; registra listener `job-event` → `webContents.send`).
6. `before-quit` → `jobManager.cancelAll()` (⚠ ENG-003), `stopPreviewServer()`, `closeDb()` (flush síncrono).

---

## 6. Estrutura do repositório

```
Clipforge/                      raiz do repositório Git
├── apps/desktop/
│   ├── electron/               processo principal (bootstrap, IPC, settings)
│   ├── preload/                bridge contextBridge
│   └── renderer/               index.html (CSP) + src/ React
├── packages/                   módulos lógicos do main/compartilhados (ver §5.2)
├── services/ai-services/       contratos de IA (somente tipos)
├── tests/
│   ├── unit/                   Vitest, lógica pura (42 testes)
│   ├── media/                  Vitest + FFmpeg real (6 testes)
│   ├── integration/            vazio (README)
│   └── e2e/                    procedimento manual (README)
├── scripts/                    gen-test-video.sh, benchmark.sh (requer ffmpeg)
├── docs/                       INSTALL.md, USAGE.md, ARCHITECTURE.md
├── assets/                     ícones (buildResources do electron-builder)
├── electron.vite.config.ts     build main/preload/renderer + aliases
├── vitest.config.ts            aliases + include tests/**/*.test.ts
├── tsconfig*.json              projetos node e web (strict)
├── tailwind.config.js, postcss.config.js
├── electron-builder.yml        Linux AppImage/deb, saída release/
├── .github/workflows/ci.yml    CI: typecheck, testes (com ffmpeg), build e audit
├── ENGINEERING_STANDARDS.md, PROJECT_CONTEXT.md, TECHNICAL_ROADMAP.md
└── out/                        build gerado (ignorado pelo Git)
```

---

## 7. Fluxos funcionais

### 7.1 Importar vídeos
| Aspecto | Descrição |
|---|---|
| Ator | Usuário (Biblioteca ou Editor) |
| Entrada | Diálogo nativo de arquivos (`media:import-pick`), de pasta (`media:import-dir`, recursivo opcional) ou lista de caminhos (`media:import-paths`, usado pelo drag & drop) + `projectId` atual (ou `null` = biblioteca global) |
| Processamento | Para até 100 caminhos: `path.resolve` → existe/legível → extensão na whitelist → não duplicado no projeto → `probeFile` (ffprobe JSON) |
| Regras | Extensões: mp4, mov, mkv, avi, webm, m4v, mpeg, mpg, ts, mts. Precisa de faixa de vídeo e duração > 0. Mesmo arquivo em outro projeto vira **outra linha** (`id::projectId`). |
| Saída | `ImportResult { imported[], skipped[{path, reason}] }`; UI lista ignorados |
| Persistência | Tabela `media` (`INSERT OR REPLACE`), `info_json` com o `MediaInfo` completo |
| Erros | Motivos textuais por arquivo; nunca lança para arquivo inválido |

Observação: abrir um vídeo da Biblioteca sem projeto aberto **cria um projeto** com o nome do arquivo, mas a mídia continua associada à biblioteca global (`project_id NULL`). Como `openProject` recarrega a lista de mídias filtrando pelo novo projeto, a mídia selecionada não está nessa lista e o editor (timeline, painel de mídia) provavelmente não a encontra — leitura do código, não verificado na UI (ENG-009).

### 7.2 Reproduzir mídia
| Aspecto | Descrição |
|---|---|
| Entrada | `mediaId` (`media:url`) |
| Processamento | Se `browserPlayable` (container mp4/m4v/webm/mov **e** codec h264/vp8/vp9/av1/mpeg4/mjpeg/theora) → serve o original; senão gera `cache/preview/<id>.mp4` (libx264 veryfast CRF 28, 720p, AAC 128k) e serve a prévia |
| Saída | `{ url: http://127.0.0.1:<porta>/media/<sha1(caminho)>, transcoded }` |
| Regras | O original nunca é alterado; servidor só serve tokens registrados |
| Erros | Falha na prévia lança `Error` → rejeição do `invoke` (UI fica em "Carregando vídeo…") |

Thumbnails (`media:thumbnails`): até 60 tiles 160×90 JPEG em `cache/thumbs`, 3 em paralelo, intervalo ≥ configuração. Waveform (`media:waveform`): PCM mono 8 kHz → 20 picos/s, limite 4 h e 120 s de processamento, cache JSON em `cache/waveform`.

### 7.3 Marcar e editar clipes
| Aspecto | Descrição |
|---|---|
| Entrada | Playhead (µs), teclas `I`/`O`, botão "+ Clipe", arrastos na timeline, inputs de tempo |
| Regras | Out > In; divisão exige ≥ 50 ms (`MIN_SEGMENT_US`) de cada lado; arrasto de borda mantém ≥ 100 ms; snap a keyframe num raio de ~8 px quando ativado |
| Persistência | Cada mutação chama `project:save-segments` → apaga e reinsere todos os segmentos do projeto; atualiza `projects.updated_at` |
| Undo/redo | Pilha em memória no `EditorView` (perdida ao sair da view) |

### 7.4 Sugestões automáticas
- **Falas:** `silencedetect=noise=-35dB:d=0.5` → inverte silêncios → trechos com som ≥ 1 s viram segmentos "Fala N".
- **Cenas:** `select='gt(scene,0.4)',showinfo` → intervalos entre cortes ≥ 1 s viram "Cena N".
- Decodificam o arquivo inteiro; sem progresso nem cancelamento.

### 7.5 Exportar
| Aspecto | Descrição |
|---|---|
| Ator | Usuário, via `ExportDialog` |
| Entrada | Segmentos **da mídia atualmente aberta**, `ExportSettings`, diretório de saída (obrigatório no diálogo) |
| Processamento | `jobs:enqueue` cria um job por segmento: nome = `expandNameTemplate` (sanitizado) → `uniqueOutputPath` (sufixo `_01`, `_02`… se existir). Em seguida o diálogo chama `jobs:start` |
| Decisão de modo | `precise` → sempre reencode. `fast`/`auto` → stream copy se `canStreamCopy` (mesmo codec, sem mudança de resolução/aspecto/fps/áudio, container compatível); senão reencode. Observação: com `mode='fast'` e configurações incompatíveis, o plano também cai para reencode |
| argv fast | `-ss S -to E -i IN -map 0 -c copy [-movflags +faststart] -progress pipe:1 OUT` |
| argv precise | `-i IN -ss S -to E -c:v libx264|libx265|libvpx-vp9 (CRF por preset ou bitrate) -preset … -pix_fmt yuv420p [-vf scale/crop/pad/fps] [áudio copy/aac/libopus + -af volume/loudnorm] …` |
| Saída | Arquivo no diretório escolhido; `.srt` opcional ao lado |
| Persistência | Tabela `jobs` (snapshot de `settings_json`, caminho de saída, status, progresso) |
| Erros | Mídia ausente/arquivo inexistente → `failed`; código ≠ 0 → `failed` com resumo das linhas de erro do stderr; saída parcial removida |

### 7.6 Fila de processamento (máquina de estados)

```mermaid
stateDiagram-v2
  [*] --> pending: enqueue
  pending --> preparing: pump (vaga de concorrência)
  preparing --> processing: spawn ffmpeg
  processing --> completed: code 0 e arquivo existe
  processing --> failed: code != 0
  preparing --> failed: mídia/arquivo ausente
  processing --> paused: pause()
  paused --> pending: resume()
  pending --> cancelled: cancelJob / cancelAll
  processing --> cancelled: cancelJob / cancelAll
  paused --> cancelled: cancelAll
  processing --> interrupted: queda do app (openDb)
  interrupted --> pending: recoverInterrupted (no boot)
  failed --> pending: retry
  cancelled --> pending: retry
  completed --> [*]: remove / clear
```

- Concorrência 1–8 (padrão 2). `pump()` lê pendentes do banco por `created_at`.
- Progresso: cada bloco `progress=` do FFmpeg atualiza o job no banco e emite `jobs:event`; o renderer recarrega a lista inteira de jobs a cada evento.
- Pausar **mata** o FFmpeg; retomar reprocessa o clipe do início (sobrescreve a saída via `-y`).

### 7.7 Projetos e configurações
- Projetos: CRUD simples; excluir remove jobs, segmentos e mídias do projeto **no banco**.
- Configurações: `settings:get` devolve `AppSettings` mesclado com defaults; `settings:save` persiste (com `telemetry` forçado a `false`) e aplica concorrência imediatamente.

---

## 8. Modelo de dados

**Banco:** SQLite (sql.js) em memória, persistido em `~/.config/clipforge/clipforge.db` (Linux, `app.getPath('userData')`). Escrita do arquivo inteiro com debounce de 500 ms e `.tmp` + `rename`.

```mermaid
erDiagram
  projects ||--o{ media : "project_id (opcional)"
  projects ||--o{ segments : project_id
  media ||--o{ segments : media_id
  projects ||--o{ jobs : project_id
  media ||--o{ jobs : media_id
  segments ||--o{ jobs : "segment_id (snapshot)"
  projects { TEXT id PK; TEXT name; INTEGER created_at; INTEGER updated_at }
  media { TEXT id PK; TEXT project_id; TEXT path; TEXT file_name; TEXT info_json; INTEGER missing; INTEGER imported_at }
  segments { TEXT id PK; TEXT project_id; TEXT media_id; TEXT name; INTEGER start_us; INTEGER end_us; INTEGER ord; INTEGER created_at }
  jobs { TEXT id PK; TEXT project_id; TEXT media_id; TEXT segment_id; TEXT clip_name; TEXT media_path; INTEGER start_us; INTEGER end_us; TEXT settings_json; TEXT output_path; TEXT status; REAL progress; REAL speed_x; INTEGER pid; TEXT error; INTEGER created_at; INTEGER started_at; INTEGER finished_at }
  settings { TEXT key PK; TEXT value_json }
```

| Entidade | Regras e particularidades |
|---|---|
| `projects` | id UUID. `updated_at` muda em renomear e em salvar segmentos |
| `media` | id = primeiros 16 hex de `sha1(caminho:tamanho:mtime)`; se o mesmo arquivo for importado em outro projeto, id = `<hash>::<projectId|library>`. `project_id NULL` = biblioteca global. `info_json` guarda `MediaInfo` (o `id`/`path` das colunas prevalecem na leitura) |
| `segments` | Substituídos por completo a cada salvamento do projeto. `ord` define a ordem no painel |
| `jobs` | Guarda snapshot (nome do clipe, caminho, intervalo, configurações) — independente de alterações posteriores no segmento. Índice por `status` |
| `settings` | Chave `app` → `AppSettings` JSON |

Índices: `idx_media_project`, `idx_segments_project`, `idx_jobs_status`.
Integridade: **sem FOREIGN KEY**; cascata feita em `deleteProject`. **Sem transações explícitas.**
Migrations: **inexistentes** — schema aplicado com `CREATE TABLE IF NOT EXISTS` a cada abertura.

### Dados fora do banco
| Local (sob `userData`) | Conteúdo | Limpeza |
|---|---|---|
| `cache/thumbs/<mediaId>_<seg>.jpg` | thumbnails | nenhuma automática (`pruneThumbnailCache` existe, não é chamada) |
| `cache/waveform/<mediaId>.json` | picos de áudio | nenhuma |
| `cache/preview/<mediaId>.mp4` | prévias transcodificadas (podem ser grandes) | nenhuma |
| `~/Documents/ClipForge` | criado como diretório padrão de exportação | — |

---

## 9. APIs e integrações

### 9.1 API interna (IPC) — `window.clipforge`
| Domínio | Canal | Método | Usado pela UI |
|---|---|---|---|
| media | `media:import-pick` | `importPickFiles(projectId)` | sim |
| media | `media:import-dir` | `importPickDirectory(projectId, includeSubdirs)` | sim |
| media | `media:import-paths` | `importPaths(paths, projectId)` | sim (drag & drop) |
| media | `media:probe` | `probeFile(path)` | **não** |
| media | `media:exists` | `mediaExists(path)` | **não** |
| media | `media:relocate` | `relocateMedia(mediaId)` | **não** |
| media | `media:url` | `getMediaUrl(mediaId)` | sim |
| media | `media:thumbnails` | `getThumbnails(mediaId, intervalSec?)` | sim |
| media | `media:waveform` | `getWaveform(mediaId)` | sim |
| media | `media:keyframes` | `getKeyframes(mediaId)` | sim (snap) |
| media | `media:detect-scenes` | `detectScenes(mediaId, threshold?)` | sim |
| media | `media:detect-silences` | `detectSilences(mediaId, noiseDb?, minDur?)` | sim |
| project | `project:list/create/rename/delete` | `listProjects`, `createProject`, `renameProject`, `deleteProject` | sim |
| project | `project:media` | `getProjectMedia(projectId?)` | sim |
| project | `project:segments`, `project:save-segments` | `listSegments`, `saveSegments` | sim |
| jobs | `jobs:enqueue/list/start/pause/resume/cancel/cancel-all/retry/remove/clear-finished` | idem | sim |
| jobs | `jobs:event` (push main→renderer) | `onJobEvent(cb)` | sim |
| export | `export:pick-dir`, `export:resolve-preview`, `export:estimate-name` | idem | sim |
| export | `export:open-path` | `openPath(path)` | **não** |
| export | `export:show-in-folder` | `showInFolder(path)` | sim |
| sys/settings | `sys:hardware`, `settings:get`, `settings:save`, `sys:pick-dir` | idem | sim |
| sys | `sys:check-path` | — (registrado no main, não exposto no preload) | **não** |

Nenhum handler valida argumentos (SEC-001).

### 9.2 Servidor de mídia local
- `GET http://127.0.0.1:<porta efêmera>/media/<40 hex>` → arquivo registrado; suporta `Range` (206).
- Token = `sha1(caminho absoluto)` (determinístico), registro em memória sem expiração; cabeçalho `Access-Control-Allow-Origin: *` (SEC-003).
- CSP do renderer permite `media-src`/`img-src`/`connect-src` em `http://127.0.0.1:*`.

### 9.3 Integrações externas
| Integração | Como | Limitações |
|---|---|---|
| `ffmpeg` / `ffprobe` | Resolvidos por `CLIPFORGE_FFMPEG`/`CLIPFORGE_FFPROBE` → `which` → `/usr/bin`, `/usr/local/bin`, `/snap/bin`; executados com `spawn`/`execFile` (argv) | Não embarcados; ausência só aparece como falha de operação; disponibilidade de `libx265`, `libvpx-vp9`, `libopus` depende do build do sistema |
| Sistema operacional | `dialog`, `shell.showItemInFolder`, `shell.openPath`, `shell.openExternal` (https) | — |

Nenhuma API de rede.

---

## 10. Configuração e execução

**Pré-requisitos:** Linux (X11/Wayland), Node.js 20+, `ffmpeg` e `ffprobe` (`sudo apt install ffmpeg`).

| Comando | Efeito |
|---|---|
| `npm install` | instala dependências (lockfile versionado) |
| `npm run dev` | electron-vite em modo dev (hot reload; define `ELECTRON_RENDERER_URL`) |
| `npm run typecheck` | `tsc --noEmit` nos projetos node e web |
| `npm test` | Vitest: unit + media (requer ffmpeg) |
| `npm run test:media` | só integração com FFmpeg |
| `npm run build` | gera `out/` |
| `npm start` | `electron-vite preview` do build |
| `npm run package` / `package:dir` | build + electron-builder → `release/` (AppImage, deb) |
| `scripts/gen-test-video.sh [saida] [dur]` | vídeo sintético para testes manuais |
| `scripts/benchmark.sh [dir]` | mede ffmpeg copy/x264/crop diretamente (não usa o app) |

**Variáveis de ambiente:**
| Variável | Obrigatória | Uso |
|---|---|---|
| `CLIPFORGE_FFMPEG` | não | caminho do binário ffmpeg |
| `CLIPFORGE_FFPROBE` | não | caminho do binário ffprobe |
| `ELECTRON_RENDERER_URL` | não (injetada pelo electron-vite) | ativa modo dev |

Não há `.env`, segredos, Docker nem banco externo. O banco é criado automaticamente no primeiro uso.

---

## 11. Ambientes

| Ambiente | Existe? | Características |
|---|---|---|
| Desenvolvimento | sim | `npm run dev`, renderer servido pelo Vite, DevTools disponíveis por padrão do Electron |
| Teste automatizado | local e GitHub Actions | Vitest com ffmpeg do sistema; CI (`.github/workflows/ci.yml`) roda typecheck, testes, build e audit em PRs e pushes para `main`/`development` |
| Homologação | não | — |
| Produção | **não confirmado** | não há release publicada; o pacote AppImage/.deb não foi gerado/testado nesta revisão |

Diferença relevante: em dev o renderer carrega via URL do Vite; em build via `loadFile(out/renderer/index.html)`. O caminho de dados (`userData`) é o mesmo em ambos (`~/.config/clipforge`), portanto **dev e app instalado compartilham o mesmo banco** — informação inferida do comportamento padrão do Electron com o mesmo `name`, não verificada.

---

## 12. Decisões arquiteturais

Decisões **vigentes** reconstruídas a partir do código e de `docs/ARCHITECTURE.md`. Alternativas marcadas "(inferido)" não estão documentadas pelo autor.

| ID | Decisão | Contexto / problema | Justificativa | Consequências | Alternativas | Situação |
|---|---|---|---|---|---|---|
| ADR-001 | App desktop Electron, processamento 100% local | Privacidade e velocidade com arquivos grandes | Sem upload; acesso direto a FFmpeg e disco | Distribuição por SO; dependência do FFmpeg local | App web com upload (inferido) | Vigente |
| ADR-002 | Tempo interno em µs inteiros (`Microseconds`) | Erros de ponto flutuante em cortes | Precisão determinística; conversão só nas bordas | Toda API de tempo usa µs | Segundos float | Vigente |
| ADR-003 | sql.js (WASM) em vez de better-sqlite3 | Módulos nativos exigem rebuild para o ABI do Electron | Build simples, sem toolchain nativa | Banco inteiro em memória; persistência por export completo; WAL inócuo; durabilidade limitada ao debounce | better-sqlite3 | Vigente |
| ADR-004 | Servidor HTTP em 127.0.0.1 para `<video>` + prévia transcodificada | Seek eficiente sem carregar vídeo em memória; codecs não suportados pelo Chromium | `Range` nativo; original intocado | Porta local acessível a outros processos; cache de prévias cresce | Protocolo customizado Electron (inferido) | Vigente |
| ADR-005 | FFmpeg do sistema via `spawn`/`execFile` com argv | Segurança (sem injeção) e licenciamento | Sem shell; sem redistribuir FFmpeg | Requer ffmpeg instalado; recursos variam por build | Embarcar ffmpeg-static (inferido) | Vigente |
| ADR-006 | Modos fast/precise/auto | Trade-off velocidade × precisão | Stream copy instantâneo quando possível | Fast corta em keyframe (duração imprecisa) | Sempre reencodar | Vigente |
| ADR-007 | `packages/*` como módulos por alias, sem workspaces | Separação lógica sem overhead | "sem workspaces npm vazios" (docs) | Aliases devem ser mantidos em 3–4 configs | npm/pnpm workspaces | Vigente |
| ADR-008 | Fila de jobs persistida no SQLite com máquina de estados | Lotes longos e recuperação após queda | Estado sobrevive a reinício | Escrita no banco a cada progresso | Fila em memória | Vigente |
| ADR-009 | Telemetria permanentemente desativada | Privacidade | Campo `telemetry: false` travado no tipo e no save | Sem métricas de uso | — | Vigente |
| ADR-010 | Alvo de distribuição apenas Linux (AppImage + deb) | Escopo inicial | Configuração do electron-builder | Sem Windows/macOS | — | Vigente |

Nenhuma decisão pendente registrada. Propostas de mudança (ex.: atualizar Electron, migrations) estão no roadmap como **recomendações**, não decisões.

---

## 13. Restrições e limitações

### 13.1 Técnicas
- Requer FFmpeg/FFprobe instalados; o app não verifica proativamente na inicialização.
- Persistência sql.js: até ~500 ms de alterações podem ser perdidas em queda; custo de escrita proporcional ao tamanho total do banco.
- Exportação processa apenas clipes da mídia aberta; não há "exportar projeto inteiro".
- Modo fast corta em keyframes (início pode recuar até o keyframe anterior).
- Precisão de passo de quadro no player usa `fpsAvg` (aproximação em VFR).
- Histórico limitado aos 500 jobs mais recentes (`listJobs`).
- Waveform limitada a 4 h de áudio / 120 s de processamento; thumbnails limitadas a 60 por vídeo.

### 13.2 Operacionais
- Sem release, sem assinatura de pacote, sem logs em arquivo. CI ativo e passando; o check `typecheck · test · build` é obrigatório em `main` e `development` (ruleset no GitHub, DEVOPS-001).
- `.deb` não declara dependência de `ffmpeg`.
- `package.json` contém autor/homepage placeholder (`clipforge@localhost`, `clipforge.local`) usados pelo electron-builder nos metadados do pacote.

### 13.3 Pontos frágeis / riscos conhecidos
Ver TECHNICAL_ROADMAP §2 (resumo): drag & drop (ENG-002), encerramento cancela fila (ENG-003), IPC sem validação (SEC-001), Electron sem suporte (SEC-002), servidor local com CORS `*` (SEC-003) e parse de `Range` frágil (SEC-004).

### 13.4 Código sem uso identificado
`pruneThumbnailCache`, `thumbUrl`, `markMediaMissing`, `JobManager.isRunning`, evento `queue-drained`, tipos `AnalysisResult`/`ExportPreviewInfo`, handler `sys:check-path`, `<input ref={fileRef}>` oculto no `EditorView` (nunca acionado), casos duplicados no `switch` de atalhos do `EditorView`, contratos em `services/ai-services`.

### 13.5 Divergências entre documentação de usuário e código
Listadas em DOC-001 (ex.: `docs/INSTALL.md` cita saída em `dist/`, o builder usa `release/`; `docs/USAGE.md` diz que `S` cria clipe, o código divide; README afirma "tokens não enumeráveis" e "relocalização"; conversão para MP3 inexistente).

---

## 14. Glossário

| Termo | Significado |
|---|---|
| Clipe / segmento | Intervalo `[startUs, endUs)` de uma mídia, persistido em `segments` |
| In / Out | Marcadores temporários de início/fim antes de criar um clipe |
| Playhead | Posição atual de reprodução (µs) |
| µs (`Microseconds`) | Unidade interna de tempo (inteiro) |
| Stream copy / modo fast | Corte sem recodificação (`-c copy`), limitado a keyframes |
| Modo precise | Reencode com seek após `-i`, frame-exato |
| Modo auto | Usa fast quando `canStreamCopy` permite; senão precise |
| Keyframe | Quadro I; pontos onde stream copy pode começar |
| Snap | Atração de marcadores/bordas ao keyframe mais próximo |
| Job | Unidade de exportação de um clipe na fila |
| Pump | Rotina do `JobManager` que inicia jobs até o limite de concorrência |
| Prévia transcodificada | MP4 H.264 720p gerado em cache para formatos não reproduzíveis |
| `browserPlayable` | Mídia reproduzível nativamente pelo Chromium |
| Biblioteca global | Mídias com `project_id NULL` |
| `userData` | Diretório de dados do app (`~/.config/clipforge` no Linux) |
| CRF | Constant Rate Factor — parâmetro de qualidade dos encoders x264/x265/VP9 |
| LUFS / loudnorm | Normalização de loudness (alvo −16 LUFS) |
| Letterbox | Encaixe com barras pretas para outro aspecto |

---

## 15. Referências

- Documentação interna: `README.md`, `docs/INSTALL.md`, `docs/USAGE.md`, `docs/ARCHITECTURE.md`, `tests/e2e/README.md`, `tests/integration/README.md`.
- Electron — segurança: https://www.electronjs.org/docs/latest/tutorial/security
- Electron — ciclo de suporte: https://www.electronjs.org/docs/latest/tutorial/electron-timelines
- Electron — `webUtils.getPathForFile` (substituto de `File.path`): https://www.electronjs.org/docs/latest/api/web-utils
- electron-vite: https://electron-vite.org/
- electron-builder: https://www.electron.build/
- sql.js: https://sql.js.org/
- FFmpeg — documentação: https://ffmpeg.org/ffmpeg.html · filtros: https://ffmpeg.org/ffmpeg-filters.html
- Tailwind CSS — configuração de `content`: https://tailwindcss.com/docs/content-configuration
- Vitest: https://vitest.dev/
- OWASP — Desktop App Security Top 10: https://owasp.org/www-project-desktop-app-security-top-10/
- LGPD — Lei nº 13.709/2018.
