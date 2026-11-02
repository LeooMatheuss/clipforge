import { execFile } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { ffprobePath } from './bin'
import { extOf } from '@core/paths'
import { secondsToUs, type AudioTrackInfo, type MediaInfo } from '@shared-types/types'

const execFileP = promisify(execFile)

/** Containers/codecs que o <video> do Chromium reproduz nativamente. */
const BROWSER_CONTAINERS = new Set(['mp4', 'm4v', 'webm', 'mov'])
const BROWSER_VIDEO_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1', 'mpeg4', 'mjpeg', 'theora'])

function stableId(filePath: string, stat: fs.Stats): string {
  return crypto
    .createHash('sha1')
    .update(`${filePath}:${stat.size}:${stat.mtimeMs}`)
    .digest('hex')
    .slice(0, 16)
}

function parseRational(value: string | undefined): number {
  if (!value) return 0
  const [n, d] = value.split('/').map(Number)
  if (!n || !d) return n || 0
  return n / d
}

interface FfprobeStream {
  index: number
  codec_name?: string
  codec_type?: string
  width?: number
  height?: number
  avg_frame_rate?: string
  r_frame_rate?: string
  bit_rate?: string
  channels?: number
  sample_rate?: string
  duration?: string
  side_data_list?: { rotation?: number; side_data_type?: string }[]
  tags?: { rotate?: string; language?: string; title?: string }
}

interface FfprobeOutput {
  format?: {
    filename?: string
    format_name?: string
    duration?: string
    size?: string
    bit_rate?: string
  }
  streams?: FfprobeStream[]
}

/** Analisa um arquivo com ffprobe. Nunca lança: devolve MediaInfo com valid=false em erro. */
export async function probeFile(filePath: string): Promise<MediaInfo> {
  const resolved = path.resolve(filePath)
  const stat = await fs.promises.stat(resolved).catch(() => null)
  const base: MediaInfo = {
    id: stat ? stableId(resolved, stat) : crypto.createHash('sha1').update(resolved).digest('hex').slice(0, 16),
    path: resolved,
    fileName: path.basename(resolved),
    fileSize: stat?.size ?? 0,
    formatName: '',
    container: extOf(resolved),
    durationUs: 0,
    width: 0,
    height: 0,
    rotation: 0,
    fpsAvg: 0,
    variableFps: false,
    videoCodec: '',
    videoBitrate: 0,
    audioTracks: [],
    hasAudio: false,
    browserPlayable: false,
    valid: false,
    probedAt: Date.now()
  }

  if (!stat) {
    return { ...base, error: 'Arquivo não encontrado ou sem permissão de leitura.' }
  }

  let raw: FfprobeOutput
  try {
    const { stdout } = await execFileP(
      ffprobePath(),
      [
        '-v', 'error',
        '-print_format', 'json',
        '-show_format',
        '-show_streams',
        resolved
      ],
      { maxBuffer: 16 * 1024 * 1024 }
    )
    raw = JSON.parse(stdout) as FfprobeOutput
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ...base, error: `Falha ao analisar o arquivo (corrompido ou formato inválido): ${msg.slice(0, 300)}` }
  }

  const video = raw.streams?.find((s) => s.codec_type === 'video')
  if (!video) {
    return { ...base, formatName: raw.format?.format_name ?? '', error: 'Nenhuma faixa de vídeo encontrada.' }
  }

  const durationSec = Number(raw.format?.duration ?? video.duration ?? 0)
  const audioTracks: AudioTrackInfo[] = (raw.streams ?? [])
    .filter((s) => s.codec_type === 'audio')
    .map((s) => ({
      index: s.index,
      codec: s.codec_name ?? 'unknown',
      channels: s.channels ?? 0,
      sampleRate: Number(s.sample_rate ?? 0),
      language: s.tags?.language,
      title: s.tags?.title
    }))

  const avgFps = parseRational(video.avg_frame_rate)
  const realFps = parseRational(video.r_frame_rate)
  const variableFps = Math.abs(avgFps - realFps) > 0.01

  let rotation = 0
  const side = video.side_data_list?.find((sd) => typeof sd.rotation === 'number')
  if (side?.rotation) rotation = ((side.rotation % 360) + 360) % 360
  else if (video.tags?.rotate) rotation = ((Number(video.tags.rotate) % 360) + 360) % 360

  const container = extOf(resolved)
  const videoCodec = video.codec_name ?? 'unknown'
  const browserPlayable = BROWSER_CONTAINERS.has(container) && BROWSER_VIDEO_CODECS.has(videoCodec)

  return {
    ...base,
    formatName: raw.format?.format_name ?? '',
    durationUs: secondsToUs(Number.isFinite(durationSec) ? durationSec : 0),
    width: video.width ?? 0,
    height: video.height ?? 0,
    rotation,
    fpsAvg: avgFps || realFps,
    variableFps,
    videoCodec,
    videoBitrate: Number(video.bit_rate ?? raw.format?.bit_rate ?? 0),
    audioTracks,
    hasAudio: audioTracks.length > 0,
    browserPlayable,
    valid: durationSec > 0,
    error: durationSec > 0 ? undefined : 'Duração inválida — arquivo possivelmente corrompido.'
  }
}
