import path from 'node:path'
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import { ffmpegPath } from './bin'
import { waveformDir, fileExists } from '@core/paths'
import type { MediaInfo, WaveformData } from '@shared-types/types'

const SAMPLE_RATE = 8000
const PEAKS_PER_SECOND = 20

/**
 * Extrai picos de amplitude do áudio para a waveform da timeline.
 * Decodifica para PCM s16 mono 8kHz via ffmpeg, reduz a picos e cacheia em JSON.
 */
export async function getWaveform(media: MediaInfo): Promise<WaveformData | null> {
  if (!media.hasAudio) return null
  const cacheFile = path.join(waveformDir(), `${media.id}.json`)
  if (fileExists(cacheFile)) {
    try {
      return JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as WaveformData
    } catch {
      /* regenera */
    }
  }

  const peaks = await extractPeaks(media.path)
  if (!peaks) return null
  const data: WaveformData = {
    mediaId: media.id,
    sampleRate: SAMPLE_RATE,
    peaksPerSecond: PEAKS_PER_SECOND,
    peaks
  }
  try {
    fs.writeFileSync(cacheFile, JSON.stringify(data))
  } catch {
    /* ignore */
  }
  return data
}

function extractPeaks(inputPath: string): Promise<number[] | null> {
  return new Promise((resolve) => {
    const proc = spawn(ffmpegPath(), [
      '-hide_banner', '-loglevel', 'error',
      '-i', inputPath,
      '-vn',
      '-ac', '1',
      '-ar', String(SAMPLE_RATE),
      '-f', 's16le',
      'pipe:1'
    ], { stdio: ['ignore', 'pipe', 'ignore'] })

    const samplesPerPeak = Math.floor(SAMPLE_RATE / PEAKS_PER_SECOND)
    const peaks: number[] = []
    let leftover = Buffer.alloc(0)
    let maxSamples = SAMPLE_RATE * 60 * 60 * 4 // limite 4h de áudio
    let aborted = false

    const done = (result: number[] | null) => {
      if (!aborted) {
        aborted = true
        try {
          proc.kill()
        } catch {
          /* ignore */
        }
        resolve(result)
      }
    }

    proc.stdout?.on('data', (chunk: Buffer) => {
      const buf = Buffer.concat([leftover, chunk])
      const nSamples = Math.floor(buf.length / 2)
      let pos = 0
      let peak = 0
      for (let i = 0; i < nSamples; i++) {
        const v = Math.abs(buf.readInt16LE(i * 2)) / 32768
        if (v > peak) peak = v
        pos++
        if (pos >= samplesPerPeak) {
          peaks.push(peak)
          peak = 0
          pos = 0
          maxSamples -= samplesPerPeak
          if (maxSamples <= 0) return done(peaks)
        }
      }
      leftover = buf.slice(nSamples * 2)
    })

    proc.on('close', () => done(peaks.length ? peaks : null))
    proc.on('error', () => done(null))
    setTimeout(() => done(peaks.length ? peaks : null), 120_000).unref()
  })
}
