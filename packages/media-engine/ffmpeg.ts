import { spawn, type ChildProcess, execFileSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { ffmpegPath } from './bin'

export interface FfmpegProgress {
  /** posição processada em µs */
  outTimeUs: number
  speedX: number | null
  frame: number
  fps: number
  bitrateKbps: number | null
}

export interface RunHandle {
  /** envia 'q' para encerramento gracioso, depois SIGKILL se necessário */
  cancel: () => void
  process: ChildProcess
  done: Promise<{ code: number | null; stderrTail: string }>
}

export interface FfmpegRunnerEvents {
  progress?: (p: FfmpegProgress) => void
}

/**
 * Executa ffmpeg com argumentos estruturados (sem shell).
 * Usa `-progress pipe:1` para progresso real e guarda o fim do stderr p/ diagnóstico.
 */
export function runFfmpeg(
  args: string[],
  events: FfmpegRunnerEvents = {}
): RunHandle {
  const proc = spawn(ffmpegPath(), args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, AV_LOG_FORCE_NOCOLOR: '1' }
  })

  const emitter = new EventEmitter()
  let stderrTail = ''
  const tailLimit = 16 * 1024

  proc.stderr?.on('data', (chunk: Buffer) => {
    const text = chunk.toString('utf8')
    stderrTail = (stderrTail + text).slice(-tailLimit)
    emitter.emit('stderr', text)
  })

  // -progress escreve pares k=v em stdout (pipe:1) ou no FD definido
  let progressBuf = ''
  proc.stdout?.on('data', (chunk: Buffer) => {
    progressBuf += chunk.toString('utf8')
    let idx: number
    while ((idx = progressBuf.indexOf('progress=')) !== -1) {
      const block = progressBuf.slice(0, idx)
      progressBuf = progressBuf.slice(idx)
      const lineEnd = progressBuf.indexOf('\n')
      if (lineEnd === -1) {
        progressBuf = block + progressBuf
        break
      }
      const progressLine = progressBuf.slice(0, lineEnd)
      progressBuf = progressBuf.slice(lineEnd + 1)
      const fields = Object.fromEntries(
        (block + progressLine + '\n')
          .split('\n')
          .filter((l) => l.includes('='))
          .map((l) => {
            const eq = l.indexOf('=')
            return [l.slice(0, eq).trim(), l.slice(eq + 1).trim()]
          })
      )
      const outTimeUs = Number(fields.out_time_us ?? 0)
      const speed = parseFloat(String(fields.speed ?? '0').replace('x', ''))
      events.progress?.({
        outTimeUs: Number.isFinite(outTimeUs) ? outTimeUs : 0,
        speedX: Number.isFinite(speed) && speed > 0 ? speed : null,
        frame: Number(fields.frame ?? 0),
        fps: Number(fields.fps ?? 0),
        bitrateKbps: fields.bitrate ? parseBitrate(fields.bitrate) : null
      })
    }
  })

  const done = new Promise<{ code: number | null; stderrTail: string }>((resolve) => {
    proc.on('error', (err) => {
      stderrTail += `\nspawn error: ${err.message}`
      resolve({ code: -1, stderrTail })
    })
    proc.on('close', (code) => resolve({ code, stderrTail }))
  })

  let cancelSent = false
  return {
    process: proc,
    done,
    cancel: () => {
      if (cancelSent || proc.killed) return
      cancelSent = true
      try {
        proc.kill('SIGTERM')
      } catch {
        /* ignore */
      }
      // fallback hard kill se não morrer em 3s
      setTimeout(() => {
        try {
          if (!proc.killed) proc.kill('SIGKILL')
        } catch {
          /* ignore */
        }
      }, 3000).unref()
    }
  }
}

function parseBitrate(value: string): number | null {
  const m = /([\d.]+)\s*kbits\/s/.exec(value)
  return m ? Number(m[1]) : null
}

/** Lista de encoders compilados no ffmpeg. */
export function listEncoders(): string[] {
  try {
    const out = execFileSync(ffmpegPath(), ['-hide_banner', '-encoders'], {
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024
    })
    return out
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^[VAS]/.test(l))
      .map((l) => l.split(/\s+/)[1])
      .filter(Boolean)
  } catch {
    return []
  }
}

/** Encoders de hardware detectados (nvenc, qsv, vaapi, v4l2m2m...). */
export function detectHwEncoders(): string[] {
  const encoders = listEncoders()
  return encoders.filter((e) =>
    /(_nvenc|_qsv|_vaapi|_v4l2m2m|_amf|videotoolbox)/.test(e)
  )
}
