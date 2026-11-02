# Guia de uso

## Fluxo básico

1. **Importar** — Na Biblioteca, clique em *Importar vídeos* (arquivos ou pasta, com opção de incluir subpastas) ou arraste arquivos para a janela.
2. **Abrir o projeto** — Na Biblioteca, clique no vídeo para abri-lo no editor. Um projeto é criado automaticamente se não houver nenhum aberto.
3. **Marcar trechos** — Na timeline, clique para mover o playhead. Pressione `I` (In) e `O` (Out) para delimitar um trecho.
4. **Criar clipes** — Clique em **+ Clipe**. Repita para quantos trechos quiser. Cada clipe pode ser renomeado, dividido, mesclado, duplicado, reordenado ou removido. `Ctrl+Z` desfaz.
5. **Exportar** — Clique em **Exportar clipes**, ajuste modo/formato/qualidade/destino e confirme. Acompanhe em **Processamento**.

## Sugestões de corte

No painel de clipes, **Sugerir: falas** cria clipes nos trechos com som
(detecta silêncios via `silencedetect` do FFmpeg) e **Sugerir: cenas** cria
clipes entre mudanças de cena (detector `scdet`). As sugestões são segmentos
normais — ajuste, renomeie ou apague antes de exportar.

## Snap a keyframes

Em Configurações → Processamento, **Snap aos keyframes** faz os marcadores e as
bordas dos clipes aderirem ao keyframe mais próximo ao arrastar (útil para
exportações sem reencodificação, que cortam em keyframes).

## Atalhos de teclado

| Tecla | Ação |
|---|---|
| `Espaço` | Play / pause |
| `I` / `O` | Marcar In / Out |
| `S` | Criar clipe a partir das marcas |
| `←` / `→` | Quadro anterior / próximo |
| `Shift` + `←`/`→` | −5s / +5s |
| `Delete` | Remover clipe selecionado |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Desfazer / refazer |
| `Ctrl+S` | Salvar clipes do projeto |

## Modos de exportação

- **Automático (recomendado)**: usa corte sem perdas (`stream copy`) quando o formato e os filtros permitem; recodifica quando você pede reescala, mudança de codec, filtros de áudio etc.
- **Rápido (sem perdas)**: cópia direta dos streams — instantâneo, sem perda de qualidade. O corte acontece no keyframe mais próximo.
- **Preciso**: recodifica o trecho quadro a quadro — início/fim exatos. Permite codec, resolução, aspecto, FPS, CRF/bitrate, volume e normalização.

### Opções

- **Container**: MP4 (H.264/AAC — máxima compatibilidade), MKV, WebM, MOV
- **Formato (aspecto)**: Original, 9:16, 1:1, 4:5, 16:9 — com crop central, crop personalizado ou letterbox
- **Áudio**: Preservar / converter (AAC/MP3/Opus com bitrate), remover, ajustar volume, normalizar −16 LUFS
- **Nome do arquivo**: template com tokens `{name}`, `{index}`, `{src}`, `{start}`, `{end}`, `{date}`

## Fila de processamento

- Vários clipes são processados em paralelo (padrão: 2 simultâneos; ajustável em Configurações).
- **Pausar** interrompe os jobs em andamento e os marca como pausados; **Retomar** reenfileira.
- **Cancelar** mata o processo FFmpeg e remove o arquivo parcial.
- Se o app fechar no meio de um processamento, os jobs voltam como *interrompidos* na próxima abertura — basta clicar em **Tentar novamente**.

## Dados do aplicativo

- Banco de dados e caches: `~/.config/clipforge/` (`clipforge.db`, `cache/thumbs`, `cache/waveform`, `cache/preview`)
- O arquivo de vídeo original **nunca** é alterado.
