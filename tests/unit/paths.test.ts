import { describe, it, expect } from 'vitest'
import { sanitizeFileName, isInside, hasAllowedExtension, extOf } from '../../packages/core/paths'

describe('sanitizeFileName', () => {
  it('remove caracteres inválidos', () => {
    expect(sanitizeFileName('a/b:c*d?.mp4')).toBe('a_b_c_d_.mp4')
  })
  it('bloqueia traversal', () => {
    const r = sanitizeFileName('../../etc/passwd')
    expect(r).not.toContain('..')
    expect(r).not.toContain('/')
    expect(r).toBe('etc_passwd')
  })
  it('fallback para nome vazio', () => {
    expect(sanitizeFileName('...')).toBe('clip')
  })
})

describe('isInside', () => {
  it('aceita caminho interno', () => {
    expect(isInside('/a/b', '/a/b/c/d.mp4')).toBe(true)
  })
  it('rejeita traversal', () => {
    expect(isInside('/a/b', '/a/c/d.mp4')).toBe(false)
    expect(isInside('/a/b', '/a/b/../c.mp4')).toBe(false)
  })
})

describe('extOf / hasAllowedExtension', () => {
  it('extrai extensão lowercase', () => {
    expect(extOf('/x/y/Vídeo.MP4')).toBe('mp4')
  })
  it('valida extensões permitidas', () => {
    expect(hasAllowedExtension('/v/a.mkv')).toBe(true)
    expect(hasAllowedExtension('/v/a.exe')).toBe(false)
    expect(hasAllowedExtension('/v/a.mp4.exe')).toBe(false)
  })
})
