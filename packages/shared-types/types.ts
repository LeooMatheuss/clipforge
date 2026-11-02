/**
 * Tipos compartilhados entre o processo principal (Electron main) e o renderer.
 *
 * Convenção de tempo: todos os timestamps internos usam microssegundos (µs)
 * como inteiros, conforme a diretriz de precisão do produto. A conversão
 * de/para segundos acontece apenas nas bordas (FFmpeg args, <video>, UI).
 */

export type Microseconds = number

export const US_PER_SECOND = 1_000_000

export function secondsToUs(seconds: number): Microseconds {
  return Math.round(seconds * US_PER_SECOND)
}

export function usToSeconds(us: Microseconds): number {
  return us / US_PER_SECOND
}

// ---------------------------------------------------------------------------
// Mídia
// ---------------------------------------------------------------------------

export interface AudioTrackInfo {
  index: number // índice global do stream no container
  codec: string
  channels: number
  sampleRate: number
  language?: string
  title?: string
}

export interface MediaInfo {
  /** hash curto estável do arquivo (conteúdo+path), usado p/ dedupe e cache */
  id: string
  path: string
  fileName: string
  fileSize: number
  formatName: string // ex: "mov,mp4,m4a,3gp,3g2,mj2"
  container: string // extensão sem ponto, lowercase
  durationUs: Microseconds
  width: number
  height: number
  /** rotação de exibição em graus (0, 90, 180, 270) */
  rotation: number
  fpsAvg: number
  /** fps variável detectado (avg != r_frame_rate) */
  variableFps: boolean
  videoCodec: string
  videoBitrate: number
  audioTracks: AudioTrackInfo[]
  hasAudio: boolean
  /** o container/codec é reproduzível nativamente pelo <video> do Chromium */
  browserPlayable: boolean
  /** arquivo considerado íntegro pelo ffprobe */
  valid: boolean
  /** mensagem de erro quando valid=false */
  error?: string
  probedAt: number
}

// ---------------------------------------------------------------------------
// Segmentos / clipes
// ---------------------------------------------------------------------------

export interface Segment {
  id: string
  projectId: string
  mediaId: string
  name: string
  startUs: Microseconds
  endUs: Microseconds
  /** ordem de exibição no painel */
  order: number
  createdAt: number
}

// ---------------------------------------------------------------------------
// Exportação
// ---------------------------------------------------------------------------

export type ExportMode = 'auto' | 'fast' | 'precise'

export type ExportContainer = 'mp4' | 'mov' | 'mkv' | 'webm'

export type VideoCodecOption = 'h264' | 'h265' | 'vp9' | 'copy'

export type ResolutionOption =
  | 'original'
  | '2160p'
  | '1440p'
  | '1080p'
  | '720p'
  | '480p'
  | 'custom'

export type FpsOption = 'original' | '24' | '25' | '30' | '50' | '60'

export type QualityPreset = 'fast' | 'saver' | 'balanced' | 'high' | 'custom'

export type AspectPreset =
  | 'original'
  | 'vertical-9x16-1080'
  | 'vertical-9x16-720'
  | 'horizontal-16x9-1080'
  | 'horizontal-16x9-720'
  | 'square-1x1-1080'
  | 'portrait-4x5-1080'

export type CropMode = 'original' | 'center' | 'custom'

export type AudioMode = 'preserve' | 'remove' | 'convert'

export interface CropRegion {
  x: number // 0..1 relativo
  y: number
  w: number
  h: number
}

export interface ExportSettings {
  mode: ExportMode
  container: ExportContainer
  videoCodec: VideoCodecOption
  resolution: ResolutionOption
  customWidth?: number
  customHeight?: number
  fps: FpsOption
  quality: QualityPreset
  /** usado quando quality === 'custom' */
  crf?: number
  videoBitrateKbps?: number
  audioMode: AudioMode
  /** índice do stream de áudio quando múltiplas faixas */
  audioTrackIndex?: number
  audioBitrateKbps: number
  volumePercent: number
  normalizeAudio: boolean
  aspectPreset: AspectPreset
  cropMode: CropMode
  cropRegion?: CropRegion
  /** template de nome: tokens {name} {index} {start} {end} {date} {src} */
  nameTemplate: string
  outputDir: string
  /** gerar arquivo SRT com os timestamps dos clipes exportados */
  exportSrt?: boolean
}

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  mode: 'auto',
  container: 'mp4',
  videoCodec: 'h264',
  resolution: 'original',
  fps: 'original',
  quality: 'balanced',
  audioMode: 'preserve',
  audioBitrateKbps: 160,
  volumePercent: 100,
  normalizeAudio: false,
  aspectPreset: 'original',
  cropMode: 'original',
  nameTemplate: '{name}_{index}',
  outputDir: ''
}

// ---------------------------------------------------------------------------
// Jobs / fila
// ---------------------------------------------------------------------------

export type JobStatus =
  | 'pending'
  | 'preparing'
  | 'processing'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'interrupted'

export interface ExportJob {
  id: string
  projectId: string
  mediaId: string
  segmentId: string
  /** snapshot do nome do clipe no momento do enqueue */
  clipName: string
  mediaPath: string
  startUs: Microseconds
  endUs: Microseconds
  settings: ExportSettings
  outputPath: string
  status: JobStatus
  progress: number // 0..1
  /** fator de velocidade reportado pelo ffmpeg (ex: 12.3x) */
  speedX: number | null
  startedAt: number | null
  finishedAt: number | null
  createdAt: number
  error: string | null
  /** pid do ffmpeg quando em execução (diagnóstico) */
  pid: number | null
}

// ---------------------------------------------------------------------------
// Projeto / biblioteca
// ---------------------------------------------------------------------------

export interface Project {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  /** ids de mídia importada neste projeto */
}

export interface ImportedMedia extends MediaInfo {
  /** id do projeto ao qual pertence (vazio = biblioteca global) */
  projectId: string | null
  /** caminho atual não encontrado no disco */
  missing: boolean
  importedAt: number
}

// ---------------------------------------------------------------------------
// Timeline aux
// ---------------------------------------------------------------------------

export interface ThumbnailStrip {
  mediaId: string
  width: number
  height: number
  /** URLs file:// ou media:// para cada tile, ordenadas */
  tiles: { startUs: Microseconds; url: string }[]
  intervalUs: Microseconds
}

export interface WaveformData {
  mediaId: string
  sampleRate: number
  /** picos normalizados 0..1, ~n picos por segundo * duration */
  peaksPerSecond: number
  peaks: number[] // normalizado 0..1
}

// ---------------------------------------------------------------------------
// Análise de conteúdo (cenas / silêncio / keyframes)
// ---------------------------------------------------------------------------

export interface SceneChange {
  /** instante da mudança de cena em µs */
  atUs: Microseconds
  /** score do detector scdet (0..1) */
  score: number
}

export interface SilenceRange {
  startUs: Microseconds
  endUs: Microseconds
}

export interface AnalysisResult {
  mediaId: string
  scenes: SceneChange[]
  silences: SilenceRange[]
}

// ---------------------------------------------------------------------------
// Hardware
// ---------------------------------------------------------------------------

export interface HardwareInfo {
  cpuModel: string
  cpuCores: number
  totalMemMb: number
  freeMemMb: number
  platform: string
  /** encoders por hardware disponíveis no ffmpeg */
  hwEncoders: string[]
  /** ffmpeg e ffprobe resolvidos */
  ffmpegPath: string
  ffprobePath: string
  ffmpegVersion: string
}

// ---------------------------------------------------------------------------
// Configurações
// ---------------------------------------------------------------------------

export interface AppSettings {
  language: 'pt-BR' | 'en'
  theme: 'dark' | 'light'
  defaultExportDir: string
  concurrency: number
  defaultExportSettings: ExportSettings
  thumbnailIntervalSec: number
  cacheDir: string
  cacheMaxMb: number
  snapToKeyframes: boolean
  telemetry: false
  shortcuts: Record<string, string>
}

export const DEFAULT_SHORTCUTS: Record<string, string> = {
  playPause: 'Space',
  markIn: 'KeyI',
  markOut: 'KeyO',
  splitSegment: 'KeyS',
  deleteSegment: 'Delete',
  undo: 'Ctrl+KeyZ',
  redo: 'Ctrl+Shift+KeyZ',
  prevFrame: 'ArrowLeft',
  nextFrame: 'ArrowRight',
  seekBack: 'Shift+ArrowLeft',
  seekForward: 'Shift+ArrowRight',
  saveProject: 'Ctrl+KeyS'
}

// ---------------------------------------------------------------------------
// Resultados de operações
// ---------------------------------------------------------------------------

export interface ImportResult {
  imported: ImportedMedia[]
  skipped: { path: string; reason: string }[]
}

export interface ExportPreviewInfo {
  /** o modo efetivamente escolhido para um segmento ('fast' resolvido) */
  resolvedMode: 'fast' | 'precise'
  reason: string
}
