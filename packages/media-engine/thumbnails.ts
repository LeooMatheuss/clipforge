import path from 'node:path'
import fs from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { ffmpegPath } from './bin'
import { thumbnailDir, fileExists } from '@core/paths'
import { usToSeconds, type MediaInfo, type ThumbnailStrip } from '@shared-types/types'

const execFileP = promisify(execFile)

const TILE_W = 160
const TILE_H = 90
const MAX_TILES = 60

/**
 * Gera uma faixa de thumbnails para a timeline (intervalo configurável,
 * resolução reduzida, cache em disco). Nunca bloqueia a UI: roda em main.
 */
export async function getThumbnailStrip(
  media: MediaInfo,
  intervalSec = 10
): Promise<ThumbnailStrip> {
  const dir = thumbnailDir()
  const durationSec = usToSeconds(media.durationUs)
  // escolhe intervalo para não exceder MAX_TILES em vídeos longos
  const effInterval = Math.max(intervalSec, Math.ceil(durationSec / MAX_TILES))
  const count = Math.max(1, Math.ceil(durationSec / effInterval))

  const tiles: { startUs: number; url: string }[] = []
  const pending: Promise<void>[] = []

  for (let i = 0; i < count; i++) {
    const tSec = i * effInterval
    const file = path.join(dir, `${media.id}_${Math.round(tSec)}.jpg`)
    const url = `clipforge-thumb://${file}`
    tiles.push({ startUs: Math.round(tSec * 1e6), url })
    if (!fileExists(file)) {
      pending.push(
        execFileP(ffmpegPath(), [
          '-hide_banner', '-loglevel', 'error',
          '-ss', tSec.toFixed(3),
          '-i', media.path,
          '-frames:v', '1',
          '-vf', `scale=${TILE_W}:${TILE_H}:force_original_aspect_ratio=decrease,pad=${TILE_W}:${TILE_H}:(ow-iw)/2:(oh-ih)/2`,
          '-y', file
        ], { timeout: 30_000 }).then(() => undefined).catch(() => undefined)
      )
      // limita paralelismo de geração
      if (pending.length >= 3) {
        await Promise.all(pending.splice(0))
      }
    }
  }
  await Promise.all(pending)

  // remove tiles que falharam (vídeo corrompido etc.)
  const ok = tiles.filter((t) => fileExists(urlToPath(t.url)))
  return { mediaId: media.id, width: TILE_W, height: TILE_H, tiles: ok, intervalUs: effInterval * 1e6 }
}

function urlToPath(url: string): string {
  return url.replace('clipforge-thumb://', '')
}

/** Limpa cache de thumbnails acima do limite configurado (LRU por mtime). */
export function pruneThumbnailCache(maxMb: number): void {
  const dir = thumbnailDir()
  const files = fs
    .readdirSync(dir)
    .map((f) => {
      const p = path.join(dir, f)
      const st = fs.statSync(p)
      return { p, size: st.size, mtime: st.mtimeMs }
    })
    .sort((a, b) => a.mtime - b.mtime)
  let total = files.reduce((s, f) => s + f.size, 0)
  const limit = maxMb * 1024 * 1024
  for (const f of files) {
    if (total <= limit) break
    try {
      fs.unlinkSync(f.p)
      total -= f.size
    } catch {
      /* ignore */
    }
  }
}
