/**
 * Análise de conteúdo no processo principal: keyframes (snap da timeline),
 * detecção de cenas e de silêncio — tudo via ffprobe/ffmpeg reais.
 * Os parsers ficam em @timeline/analysis (puros, compartilhados com o renderer).
 */
import { execFile } from 'node:child_process'
import { ffmpegPath, ffprobePath } from './bin'
import {
  parseKeyframesCsv,
  parseSceneLog,
  parseSilenceLog
} from '@timeline/analysis'
import type { MediaInfo, Microseconds, SceneChange, SilenceRange } from '@shared-types/types'

function run(bin: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
      // análises com `-f null -` terminam com código !=0; só falha se não houver saída
      if (err && !stderr && !stdout) return reject(err)
      resolve({ stdout, stderr })
    })
  })
}

const keyframeCache = new Map<string, Microseconds[]>()

/** Posições dos keyframes do vídeo (cache em memória — usado no snap). */
export async function getKeyframes(media: MediaInfo): Promise<Microseconds[]> {
  const cached = keyframeCache.get(media.id)
  if (cached) return cached
  const { stdout } = await run(ffprobePath(), [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-skip_frame', 'nokey',
    '-show_entries', 'frame=pts_time',
    '-of', 'csv=p=0',
    media.path
  ])
  const kfs = parseKeyframesCsv(stdout)
  keyframeCache.set(media.id, kfs)
  return kfs
}

/** Detecção de silêncio (silencedetect). */
export async function detectSilences(
  media: MediaInfo,
  noiseDb = -35,
  minDurationSec = 0.5
): Promise<SilenceRange[]> {
  const { stderr } = await run(ffmpegPath(), [
    '-hide_banner', '-nostats',
    '-i', media.path,
    '-af', `silencedetect=noise=${noiseDb}dB:d=${minDurationSec}`,
    '-f', 'null', '-'
  ])
  return parseSilenceLog(stderr).map((r) => ({
    ...r,
    endUs: Math.min(r.endUs, media.durationUs)
  }))
}

/** Detecção de mudanças de cena (scdet via select+showinfo). */
export async function detectScenes(media: MediaInfo, threshold = 0.4): Promise<SceneChange[]> {
  const { stderr } = await run(ffmpegPath(), [
    '-hide_banner', '-nostats',
    '-i', media.path,
    '-vf', `select='gt(scene,${threshold})',showinfo`,
    '-an', '-f', 'null', '-'
  ])
  return parseSceneLog(stderr)
}
