import { execFileSync } from 'node:child_process'
import fs from 'node:fs'

/**
 * Resolve os binários ffmpeg/ffprobe. Preferência:
 * 1. Variáveis de ambiente CLIPFORGE_FFMPEG / CLIPFORGE_FFPROBE
 * 2. Binários do PATH do sistema
 * 3. Caminhos comuns de instalação
 */
function resolveBinary(envVar: string, name: string): string {
  const envPath = process.env[envVar]
  if (envPath && fs.existsSync(envPath)) return envPath

  try {
    const found = execFileSync('which', [name], { encoding: 'utf8' }).trim()
    if (found) return found
  } catch {
    /* not on PATH */
  }

  const common = [`/usr/bin/${name}`, `/usr/local/bin/${name}`, `/snap/bin/${name}`]
  for (const p of common) {
    if (fs.existsSync(p)) return p
  }
  return name // deixa o spawn falhar com erro claro depois
}

export function ffmpegPath(): string {
  return resolveBinary('CLIPFORGE_FFMPEG', 'ffmpeg')
}

export function ffprobePath(): string {
  return resolveBinary('CLIPFORGE_FFPROBE', 'ffprobe')
}

export function ffmpegVersion(): string {
  try {
    const out = execFileSync(ffmpegPath(), ['-version'], { encoding: 'utf8' })
    return out.split('\n')[0] ?? ''
  } catch {
    return 'unavailable'
  }
}
