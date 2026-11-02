/**
 * Contratos dos serviços de IA (FASE 3 — ainda não implementada).
 *
 * O ClipForge roda 100% local; estes contratos definem a fronteira para que
 * uma implementação local (whisper.cpp, ONNX) ou remota possa ser conectada
 * futuramente sem mudar os consumidores (spec §20).
 */

/** Provedor de transcrição de áudio (ex.: whisper local, API remota). */
export interface TranscriptionService {
  transcribe(mediaPath: string, opts?: { language?: string }): Promise<Transcript>
}

export interface Transcript {
  language: string
  segments: TranscriptSegment[]
}

export interface TranscriptSegment {
  startUs: number
  endUs: number
  text: string
  confidence?: number
}

/** Provedor de detecção de silêncio — alternativa/detalhe ao waveform local. */
export interface SilenceDetectionService {
  detectSilences(mediaPath: string, thresholdDb?: number): Promise<SilenceRange[]>
}

export interface SilenceRange {
  startUs: number
  endUs: number
}

/** Provedor de geração de capítulos/sugestão de cortes. */
export interface ChapterService {
  suggestChapters(mediaPath: string): Promise<ChapterSuggestion[]>
}

export interface ChapterSuggestion {
  startUs: number
  endUs: number
  title: string
}

/** Fábrica — decide entre implementação local ou remota (FASE 4). */
export interface AiServiceRegistry {
  transcription?: TranscriptionService
  silenceDetection?: SilenceDetectionService
  chapters?: ChapterService
}
