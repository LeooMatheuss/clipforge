/**
 * Parsers e transformações puras de análise de conteúdo — sem dependências
 * Node, usados pelo media-engine (main) e pelo renderer (sugestões de corte).
 */
import {
  secondsToUs,
  type Microseconds,
  type SceneChange,
  type SilenceRange
} from '@shared-types/types'

/** Parse do stderr de `silencedetect`: extrai ranges de silêncio. */
export function parseSilenceLog(stderr: string): SilenceRange[] {
  const ranges: SilenceRange[] = []
  let pendingStart: number | null = null
  for (const line of stderr.split('\n')) {
    const start = /silence_start:\s*([\d.-]+)/.exec(line)
    if (start) {
      pendingStart = parseFloat(start[1])
      continue
    }
    const end = /silence_end:\s*([\d.-]+)\s*\|\s*silence_duration:\s*([\d.]+)/.exec(line)
    if (end && pendingStart !== null) {
      const startUs = secondsToUs(Math.max(0, pendingStart))
      const endUs = secondsToUs(parseFloat(end[1]))
      if (endUs > startUs) ranges.push({ startUs, endUs })
      pendingStart = null
    }
  }
  if (pendingStart !== null && pendingStart >= 0) {
    ranges.push({ startUs: secondsToUs(pendingStart), endUs: Number.MAX_SAFE_INTEGER })
  }
  return ranges
}

/** Parse do stderr de `select=gt(scene,T)+showinfo`: pts_time de cada corte. */
export function parseSceneLog(stderr: string): SceneChange[] {
  const scenes: SceneChange[] = []
  for (const line of stderr.split('\n')) {
    if (!line.includes('showinfo')) continue
    const pts = /pts_time:([\d.]+)/.exec(line)
    if (pts) scenes.push({ atUs: secondsToUs(parseFloat(pts[1])), score: 0 })
  }
  return scenes
}

/** Parse do csv de ffprobe com `frame=pts_time` para snap a keyframes. */
export function parseKeyframesCsv(out: string): Microseconds[] {
  return out
    .split('\n')
    .map((l) => parseFloat(l.split(',')[1] ?? l))
    .filter((n) => Number.isFinite(n))
    .map((s) => secondsToUs(s))
}

/** Inverte ranges de silêncio → trechos com som (para "Sugerir cortes"). */
export function invertSilences(
  silences: SilenceRange[],
  durationUs: Microseconds,
  minSegmentUs: Microseconds
): SilenceRange[] {
  const sorted = [...silences].sort((a, b) => a.startUs - b.startUs)
  const segments: SilenceRange[] = []
  let cursor = 0
  for (const s of sorted) {
    const start = Math.min(s.startUs, durationUs)
    const end = Math.min(s.endUs, durationUs)
    if (start - cursor >= minSegmentUs) segments.push({ startUs: cursor, endUs: start })
    cursor = Math.max(cursor, end)
  }
  if (durationUs - cursor >= minSegmentUs) segments.push({ startUs: cursor, endUs: durationUs })
  return segments
}

/** Segmentos entre cortes de cena (para "Sugerir cortes por cena"). */
export function scenesToRanges(
  scenes: SceneChange[],
  durationUs: Microseconds,
  minSegmentUs: Microseconds
): SilenceRange[] {
  const bounds = [
    0,
    ...scenes.map((s) => s.atUs).filter((t) => t > 0 && t < durationUs),
    durationUs
  ]
  const ranges: SilenceRange[] = []
  for (let i = 0; i < bounds.length - 1; i++) {
    if (bounds[i + 1] - bounds[i] >= minSegmentUs) {
      ranges.push({ startUs: bounds[i], endUs: bounds[i + 1] })
    }
  }
  return ranges
}

/** Snap de um tempo ao keyframe mais próximo dentro de `maxDistanceUs`. */
export function snapToNearestKeyframe(
  us: Microseconds,
  keyframes: Microseconds[],
  maxDistanceUs: number
): Microseconds {
  let best = us
  let bestDist = maxDistanceUs
  for (const k of keyframes) {
    const d = Math.abs(k - us)
    if (d < bestDist) {
      bestDist = d
      best = k
    }
  }
  return best
}
