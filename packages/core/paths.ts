import { app } from 'electron'
import path from 'node:path'
import fs from 'node:fs'

export function userDataDir(): string {
  return app.getPath('userData')
}

export function ensureDir(dir: string): string {
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

export function cacheDir(): string {
  return ensureDir(path.join(userDataDir(), 'cache'))
}

export function thumbnailDir(): string {
  return ensureDir(path.join(cacheDir(), 'thumbs'))
}

export function waveformDir(): string {
  return ensureDir(path.join(cacheDir(), 'waveform'))
}

export function previewDir(): string {
  return ensureDir(path.join(cacheDir(), 'preview'))
}

export function dbPath(): string {
  return path.join(userDataDir(), 'clipforge.db')
}

export function defaultProjectsDir(): string {
  return ensureDir(path.join(app.getPath('documents'), 'ClipForge'))
}

// ---------------------------------------------------------------------------
// Segurança de caminhos e nomes
// ---------------------------------------------------------------------------

const INVALID_FILENAME_CHARS = /[<>:"/\\|?*\x00-\x1f]/g
const EXT_WHITELIST = new Set([
  'mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v', 'mpeg', 'mpg', 'ts', 'mts'
])

/** Remove caracteres inválidos/perigosos de nomes de arquivo gerados. */
export function sanitizeFileName(name: string): string {
  const clean = name
    .replace(INVALID_FILENAME_CHARS, '_')
    .replace(/\.{2,}/g, '_')
    .replace(/^[_.\s]+|[_.\s]+$/g, '')
    .trim()
    .slice(0, 200)
  return clean || 'clip'
}

/** Extensão sem ponto, lowercase. */
export function extOf(filePath: string): string {
  return path.extname(filePath).replace(/^\./, '').toLowerCase()
}

/** A extensão está na lista de formatos de importação suportados. */
export function hasAllowedExtension(filePath: string): boolean {
  return EXT_WHITELIST.has(extOf(filePath))
}

/**
 * Garante que `candidate` permanece dentro de `root` (anti path traversal).
 */
export function isInside(root: string, candidate: string): boolean {
  const rel = path.relative(path.resolve(root), path.resolve(candidate))
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

/** Caminho único evitando sobrescrever arquivos existentes. */
export function uniqueOutputPath(dir: string, baseName: string, ext: string): string {
  const cleanBase = sanitizeFileName(baseName)
  let candidate = path.join(dir, `${cleanBase}.${ext}`)
  let i = 1
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${cleanBase}_${String(i).padStart(2, '0')}.${ext}`)
    i++
  }
  return candidate
}

export function fileExists(p: string): boolean {
  try {
    fs.accessSync(p, fs.constants.R_OK)
    return true
  } catch {
    return false
  }
}
