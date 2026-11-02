# Arquitetura

ClipForge é um app **Electron** dividido em três processos, com todo o trabalho pesado no processo principal e a UI desacoplada via IPC.

```
┌─────────────────────────────┐
│ Renderer (React + zustand)  │  apps/desktop/renderer
└─────────────┬───────────────┘
              │ window.clipforge (preload, contextBridge)
┌─────────────▼───────────────┐
│ Main (Node.js)              │  apps/desktop/electron
│  ├─ IPC handlers            │
│  ├─ @job-manager            │  fila persistente, concorrência, cancelamento
│  ├─ @export-engine          │  stream copy vs reencode, filtros -vf/-af
│  ├─ @media-engine           │  ffprobe, runner, thumbnails, waveform, preview
│  ├─ @storage (sql.js)       │  projetos, mídias, segmentos, jobs, settings
│  ├─ @hardware-manager       │  cpu/gpu, encoders hw, binários
│  └─ @shared-types           │  tipos + contrato IPC (timestamps em µs)
└─────────────────────────────┘
              │ spawn(argv[]) — nunca shell
┌─────────────▼───────────────┐
│ ffmpeg / ffprobe            │
└─────────────────────────────┘
```

A árvore física segue o spec §19 (`apps/desktop` + `packages/*` + `services/`),
com `packages/*` como módulos lógicos resolvidos por alias `@` — cada um com
responsabilidade real, sem workspaces npm vazios.

## Decisões-chave

- **Timestamps em microssegundos (µs) inteiros** internamente (`Microseconds`); conversão para segundos só nas bordas (FFmpeg args, exibição). Evita erro de ponto flutuante.
- **sql.js (SQLite em WASM)** em vez de better-sqlite3: elimina rebuild de módulo nativo contra o ABI do Electron. O banco é carregado em memória e persistido em `userData/clipforge.db` com flush debounced (500ms) via `.tmp`+rename atômico.
- **Servidor HTTP local (127.0.0.1, porta efêmera)** para o player `<video>`: suporta `Range` para seek. Codecs não reproduzíveis no Chromium recebem uma prévia transcodificada H.264 em cache — o original nunca é tocado.
- **FFmpeg sempre via `spawn` com array de argv** — sem shell, sem concatenação de strings. Progresso via `-progress pipe:1` (stdout), parsing de `out_time_us`/`speed`/`frame`. Cancelamento: `SIGTERM` → `SIGKILL` após 3s.
- **Dois modos de corte**:
  - *fast*: `-ss`/`-to` **antes** de `-i` + `-c copy` (keyframe-accurate, segundos);
  - *precise*: seek **depois** de `-i` + reencode (frame-exact). `auto` decide via `canStreamCopy` (compatibilidade container×codec, resolução, fps, filtros de áudio).
- **Job Manager**: jobs persistidos no SQLite com máquina de estados (`pending → preparing → processing → completed|failed`, `paused`, `cancelled`, `interrupted`). Pump com limite de concorrência configurável; na abertura, jobs que estavam `processing`/`preparing` viram `interrupted` e podem ser retomados.
- **Sanitização de segurança**: nomes de arquivo passam por `sanitizeFileName` (caracteres inválidos, `..`, bordas); extensões por whitelist; `isInside` garante que caminhos de cache/thumb fiquem no diretório esperado; CSP restritiva no renderer; `contextIsolation` + `sandbox` ativos, `nodeIntegration` off.

## Persistência

| Tabela | Conteúdo |
|---|---|
| `projects` | projetos nomeados |
| `media` | arquivos importados (id estável = sha1(path+size+mtime)) |
| `segments` | clipes marcados por mídia/projeto |
| `jobs` | fila de exportação com progresso, status, erro |
| `settings` | preferências (JSON) |

## Testes

- `tests/unit` — exportPlan (stream copy, filtros, templates), sanitização de paths, parsing de tempo.
- `tests/media/ffmpeg.test.ts` — **integração real**: gera vídeo com ffmpeg, faz probe, executa cortes (copy e reencode), crop 9:16 e remoção de áudio, validando arquivos de saída com ffprobe.
