import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { previewDir, fileExists } from '@core/paths'
import { runFfmpeg } from './ffmpeg'
import type { MediaInfo } from '@shared-types/types'

const MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  mpg: 'video/mpeg',
  mpeg: 'video/mpeg',
  ts: 'video/mp2t',
  mts: 'video/mp2t',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png'
}

/**
 * Servidor HTTP local (somente loopback) para o <video> do renderer:
 * - Serve o arquivo original com suporte a Range (seek eficiente, sem
 *   carregar o vídeo inteiro em memória).
 * - Para containers/codecs sem suporte nativo, gera uma pré-visualização
 *   transcodificada (H.264/AAC baixa resolução) em cache — o original
 *   nunca é alterado.
 */
let server: http.Server | null = null
let port = 0
const routeMap = new Map<string, string>() // token -> path no disco

export function mediaToken(filePath: string): string {
  const token = crypto.createHash('sha1').update(filePath).digest('hex')
  routeMap.set(token, filePath)
  return token
}

export function mediaUrl(filePath: string): string {
  return `http://127.0.0.1:${port}/media/${mediaToken(filePath)}`
}

export function thumbUrl(filePath: string): string {
  return `http://127.0.0.1:${port}/media/${mediaToken(filePath)}`
}

export function startPreviewServer(): Promise<number> {
  if (server) return Promise.resolve(port)
  server = http.createServer((req, res) => {
    try {
      const m = /^\/media\/([a-f0-9]{40})$/.exec(req.url ?? '')
      if (!m) {
        res.writeHead(404).end()
        return
      }
      const filePath = routeMap.get(m[1])
      if (!filePath || !fs.existsSync(filePath)) {
        res.writeHead(404).end()
        return
      }
      const stat = fs.statSync(filePath)
      const ext = path.extname(filePath).slice(1).toLowerCase()
      const mime = MIME[ext] ?? 'application/octet-stream'
      const range = req.headers.range

      if (range) {
        const match = /bytes=(\d*)-(\d*)/.exec(range)
        let start = match?.[1] ? parseInt(match[1], 10) : 0
        let end = match?.[2] ? parseInt(match[2], 10) : stat.size - 1
        if (!match?.[1] && match?.[2]) {
          // sufixo: últimos N bytes
          start = Math.max(0, stat.size - parseInt(match[2], 10))
          end = stat.size - 1
        }
        end = Math.min(end, stat.size - 1)
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Content-Type': mime,
          'Access-Control-Allow-Origin': '*'
        })
        fs.createReadStream(filePath, { start, end }).pipe(res)
      } else {
        res.writeHead(200, {
          'Content-Length': stat.size,
          'Accept-Ranges': 'bytes',
          'Content-Type': mime,
          'Access-Control-Allow-Origin': '*'
        })
        fs.createReadStream(filePath).pipe(res)
      }
    } catch {
      res.writeHead(500).end()
    }
  })
  return new Promise((resolve) => {
    server!.listen(0, '127.0.0.1', () => {
      const addr = server!.address()
      port = typeof addr === 'object' && addr ? addr.port : 0
      resolve(port)
    })
  })
}

export function stopPreviewServer(): void {
  server?.close()
  server = null
  port = 0
}

/**
 * Garante um arquivo de pré-visualização compatível com o browser.
 * Retorna o path original quando já é reproduzível, senão gera (ou reusa)
 * um MP4 H.264 reduzido em cache. O original nunca é modificado.
 */
export async function ensurePlayablePreview(
  media: MediaInfo,
  onProgress?: (ratio: number) => void
): Promise<{ path: string; transcoded: boolean }> {
  if (media.browserPlayable) return { path: media.path, transcoded: false }

  const outPath = path.join(previewDir(), `${media.id}.mp4`)
  if (fileExists(outPath)) return { path: outPath, transcoded: true }

  const args = [
    '-hide_banner', '-y',
    '-i', media.path,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28',
    '-vf', 'scale=-2:720',
    '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart',
    '-progress', 'pipe:1', '-nostats',
    `${outPath}.tmp.mp4`
  ]
  const handle = runFfmpeg(args, {
    progress: (p) => onProgress?.(p.outTimeUs / Math.max(1, media.durationUs))
  })
  const { code } = await handle.done
  if (code === 0 && fileExists(`${outPath}.tmp.mp4`)) {
    fs.renameSync(`${outPath}.tmp.mp4`, outPath)
    return { path: outPath, transcoded: true }
  }
  try {
    fs.unlinkSync(`${outPath}.tmp.mp4`)
  } catch {
    /* ignore */
  }
  throw new Error('Falha ao gerar pré-visualização para este codec/container.')
}
