<div align="center">
  <img src="assets/icon.png" alt="ClipForge" width="96" />
  <h1>ClipForge</h1>
  <p><strong>Recorte, segmente e exporte vídeos em lote — rápido, preciso e 100% local.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Electron-33-47848f?logo=electron&logoColor=white" alt="Electron" />
    <img src="https://img.shields.io/badge/React-18-149eca?logo=react&logoColor=white" alt="React" />
    <img src="https://img.shields.io/badge/TypeScript-5.6-3178c6?logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/FFmpeg-powered-0a6f2f?logo=ffmpeg&logoColor=white" alt="FFmpeg" />
    <img src="https://img.shields.io/badge/Linux-Ubuntu%2020.04%2B-e95420?logo=ubuntu&logoColor=white" alt="Linux" />
    <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT" />
  </p>
</div>

---

O **ClipForge** é um aplicativo desktop especializado em uma única coisa — e feita muito bem:
**abrir vídeos, marcar diversos trechos e exportar todos os cortes de uma vez**, com precisão de
quadros e preservação total da qualidade.

Não é um editor de vídeo completo. É um clipador profissional pensado para quem precisa extrair
momentos de vídeos longos: Shorts, Reels, TikToks, trechos de podcasts, entrevistas, lives e
gravações extensas. Todo o processamento acontece na sua máquina com FFmpeg — nenhum arquivo é
enviado para servidores externos.

## Por que ClipForge?

- **Múltiplos cortes por vídeo** — marque quantos trechos quiser e exporte tudo em uma única operação
- **Corte em segundos** — stream copy sem recompressão quando possível; reencode quadro a quadro quando necessário
- **Pronto para redes sociais** — presets 9:16, 16:9, 1:1 e 4:5 com crop central, personalizado ou letterbox
- **Fila de verdade** — processamento em lote com concorrência controlada, pausa, retomada, cancelamento e recuperação após queda
- **Nada falso** — player, timeline, progresso e exportação funcionam com dados reais do FFmpeg

## Funcionalidades

### Importação
- Arquivos avulsos, seleção múltipla, pastas (com inclusão opcional de subpastas) e drag & drop
- Formatos: MP4, MOV, MKV, AVI, WEBM, M4V, MPEG, MPG, TS, MTS
- Validação real via FFprobe — a extensão do arquivo não basta para ser aceito
- Detecção de duplicados, arquivos corrompidos, vídeos sem áudio e múltiplas faixas de áudio
- Até 100 arquivos por lote

### Player
- Play/pause, seek, passo a quadro, avanço/retrocesso de 1s, velocidade (0.25x–4x), volume, mudo e tela cheia
- Loop do segmento selecionado
- Codecs sem suporte nativo no Chromium recebem **prévia transcodificada automática** (o original nunca é alterado)
- Streaming eficiente via servidor local com suporte a `Range` — o vídeo nunca é carregado inteiro na memória

### Timeline e cortes
- Thumbnails, waveform de áudio, régua de tempo, zoom e scroll horizontal
- Marcadores In/Out arrastáveis, entrada manual de tempo (`MM:SS.mmm`), snap opcional a keyframes
- Criar, renomear, dividir, unir, duplicar, reordenar e excluir clipes — com desfazer/refazer
- Sugestões automáticas de cortes por **detecção de silêncio** e **mudanças de cena**
- Timestamps internos em microssegundos — precisão real, sem erro de ponto flutuante

### Exportação
- **Modo rápido** — `-c copy` (limitado a keyframes, sem perda de qualidade)
- **Modo preciso** — reencode frame-exato
- **Modo automático** — escolhe a melhor estratégia por clipe
- Containers: MP4 (padrão H.264/AAC), MOV, MKV, WEBM (VP9/Opus)
- Codecs: H.264, H.265, VP9 ou cópia do original
- Resoluções: original, 4K, 1440p, 1080p, 720p, 480p ou personalizada (nunca amplia sem autorização)
- FPS: original, 24, 25, 30, 50, 60
- Qualidade: Rápido, Econômico, Equilibrado, Alta qualidade ou CRF/bitrate manual
- Áudio: preservar, converter (bitrate), remover, selecionar faixa, volume e normalização LUFS (-16)
- Templates de nome de arquivo com tokens `{name} {index} {src} {start} {end} {date}`
- Geração opcional de `.srt` com os tempos de cada clipe

### Processamento em lote
- Fila persistente em SQLite com estados completos (pending → preparing → processing → completed/failed/paused/cancelled/interrupted)
- Concorrência configurável (1–8 exportações simultâneas)
- Pausar, retomar, cancelar um job ou a fila inteira (arquivo parcial é removido)
- Reprocessamento de falhas e **recuperação automática de jobs interrompidos** na próxima abertura
- Progresso real lido do FFmpeg (`-progress pipe:1`), com velocidade e ETA — sem animações falsas
- Histórico completo de exportações

### Projetos
- Projetos independentes com vídeos, clipes e configurações persistidos
- Salvamento automático a cada alteração
- Detecção de arquivo movido/ausente com relocalização
- Os arquivos originais **nunca** são modificados ou apagados

## Stack

| Camada | Tecnologia |
|---|---|
| Desktop | Electron 33 (contextIsolation + sandbox, sem nodeIntegration) |
| UI | React 18, TypeScript, Vite (electron-vite), Tailwind CSS, Lucide Icons, zustand |
| Mídia | FFmpeg/FFprobe via processos independentes com argv estruturado (nunca shell) |
| Persistência | SQLite (sql.js — mesmas garantias, sem rebuild de módulo nativo) |
| Testes | Vitest (unitários + integração real com FFmpeg) |
| Empacotamento | electron-builder (AppImage + .deb) |

## Requisitos

- **Ubuntu 20.04+** (ou Linux com X11/Wayland)
- **Node.js 20+**
- **FFmpeg + FFprobe** instalados:
  ```bash
  sudo apt install ffmpeg
  ```

## Instalação e desenvolvimento

```bash
# instalar dependências
npm install

# rodar em modo dev (hot reload)
npm run dev

# verificação de tipos
npm run typecheck

# testes (unitários + integração real com ffmpeg)
npm test

# build de produção
npm run build

# empacotar para distribuição (AppImage + .deb em release/)
npm run package
```

Guia completo: [docs/INSTALL.md](docs/INSTALL.md)

## Uso rápido

1. **Crie um projeto** na tela inicial
2. **Importe vídeos** — botão Importar, pasta ou arraste para a Biblioteca
3. **Marque os trechos** — posicione o playhead, pressione `I` (início) e `O` (fim), clique em **+ Clipe**
4. **Organize** — renomeie, divida, una ou reordene os clipes no painel lateral
5. **Exporte** — escolha modo, formato e destino; os clipes entram na fila e são processados em lote
6. **Acompanhe** na aba Processamento — pause, retome ou cancele a qualquer momento

Guia completo: [docs/USAGE.md](docs/USAGE.md)

## Atalhos padrão

| Tecla | Ação |
|---|---|
| `Espaço` | Play / Pause |
| `I` / `O` | Marcar início / fim |
| `S` | Dividir clipe no playhead |
| `Delete` | Excluir clipe selecionado |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Desfazer / Refazer |
| `←` / `→` | Frame anterior / próximo |
| `Shift+←` / `Shift+→` | −5s / +5s |
| `Ctrl+S` | Salvar projeto |

Todos os atalhos são **reconfiguráveis** em Configurações → Atalhos de teclado.

## Arquitetura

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
│  ├─ @storage                │  SQLite: projetos, mídias, segmentos, jobs
│  ├─ @hardware-manager       │  CPU/GPU, encoders hw, binários
│  └─ @shared-types           │  tipos + contrato IPC (timestamps em µs)
└─────────────┬───────────────┘
              │ spawn(argv[]) — nunca shell
┌─────────────▼───────────────┐
│ ffmpeg / ffprobe            │
└─────────────────────────────┘
```

Os módulos em `packages/*` têm responsabilidades reais e contratos claros — a mesma separação
permite, futuramente, substituir o processamento local por workers remotos sem reescrever a UI.

Detalhes e decisões de design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Estrutura do projeto

```
apps/
  desktop/
    electron/     Processo principal: bootstrap, IPC, settings
    preload/      Bridge segura (contextBridge)
    renderer/     UI React (player, timeline, painéis, views)
packages/
  shared-types/   Tipos e contrato IPC compartilhados
  core/           Segurança de paths e sanitização de nomes
  media-engine/   ffprobe, runner ffmpeg, thumbnails, waveform, preview HTTP
  export-engine/  Plano de exportação (stream copy vs reencode, filtros)
  job-manager/    Fila persistente: concorrência, cancelamento, recuperação
  storage/        SQLite + repositórios
  timeline/       Lógica de domínio de tempo e segmentos
  hardware-manager/  Detecção de CPU/GPU e binários
services/
  ai-services/    Contratos dos serviços de IA (roadmap — tipos apenas)
assets/           Ícone e identidade visual
tests/            unit · media (FFmpeg real) · integration · e2e
scripts/          Utilidades de desenvolvimento e benchmark
docs/             Instalação, uso e arquitetura
```

## Testes

```bash
npm test           # todos os testes
npm run test:media # apenas integração real com FFmpeg
```

- **Unitários** — plano de exportação, templates de nome, sanitização de paths, parsing de tempo, operações de segmentos
- **Integração real** — gera vídeo sintético com FFmpeg, faz probe, executa cortes (copy e reencode), crop 9:16 e remoção de áudio, validando a saída com ffprobe
- **E2E** — procedimento manual documentado em `tests/e2e/README.md` (automação com Playwright no roadmap)

## Segurança e privacidade

- **100% offline** — zero dependência de rede em runtime; telemetria permanentemente desativada
- `contextIsolation` + `sandbox` ativos, `nodeIntegration` desabilitado
- FFmpeg sempre executado via `spawn` com array de argumentos — nunca shell, nunca concatenação
- Nomes de arquivo sanitizados; extensões por whitelist; conteúdo validado por ffprobe
- Servidor de mídia restrito a `127.0.0.1` com tokens não enumeráveis
- Servidor de mídia efêmero com suporte a `Range`; vídeos nunca carregados inteiros em memória

## Roadmap

- [x] MVP — importação, player, timeline, múltiplos cortes, exportação, projetos, SQLite
- [x] Produtividade — fila persistente, lote, histórico, recuperação, waveform, thumbnails, sugestões por cena/silêncio
- [ ] Inteligência — transcrição local (whisper), busca por conteúdo, sugestão de melhores momentos, legendas
- [ ] Expansão — aceleração por GPU, E2E automatizado, workers remotos, versão web

## Licença

[MIT](LICENSE)
