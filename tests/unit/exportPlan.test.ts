import { describe, it, expect } from 'vitest'
import { buildExportPlan, expandNameTemplate, canStreamCopy } from '../../packages/export-engine/exportPlan'
import { DEFAULT_EXPORT_SETTINGS, secondsToUs, type MediaInfo } from '../../packages/shared-types/types'

const media: MediaInfo = {
  id: 'm1',
  path: '/videos/input.mp4',
  fileName: 'input.mp4',
  fileSize: 1000,
  formatName: 'mov,mp4,m4a,3gp,3g2,mj2',
  container: 'mp4',
  durationUs: secondsToUs(60),
  width: 1920,
  height: 1080,
  rotation: 0,
  fpsAvg: 30,
  variableFps: false,
  videoCodec: 'h264',
  videoBitrate: 5_000_000,
  audioTracks: [{ index: 1, codec: 'aac', channels: 2, sampleRate: 48000 }],
  hasAudio: true,
  browserPlayable: true,
  valid: true,
  probedAt: Date.now()
}

const seg = { startUs: secondsToUs(10), endUs: secondsToUs(20) }

describe('canStreamCopy', () => {
  it('permite copy quando nada exige reencode', () => {
    const s = { ...DEFAULT_EXPORT_SETTINGS, videoCodec: 'copy' as const }
    expect(canStreamCopy(s, media).ok).toBe(true)
  })

  it('rejeita copy quando resolução muda', () => {
    const s = { ...DEFAULT_EXPORT_SETTINGS, videoCodec: 'copy' as const, resolution: '720p' as const }
    expect(canStreamCopy(s, media).ok).toBe(false)
  })

  it('rejeita copy quando áudio é alterado', () => {
    const s = { ...DEFAULT_EXPORT_SETTINGS, videoCodec: 'copy' as const, volumePercent: 150 }
    expect(canStreamCopy(s, media).ok).toBe(false)
  })

  it('modo precise sempre rejeita copy', () => {
    const s = { ...DEFAULT_EXPORT_SETTINGS, mode: 'precise' as const }
    expect(canStreamCopy(s, media).ok).toBe(false)
  })

  it('rejeita copy para webm com h264', () => {
    const s = { ...DEFAULT_EXPORT_SETTINGS, container: 'webm' as const }
    expect(canStreamCopy(s, media).ok).toBe(false)
  })
})

describe('buildExportPlan', () => {
  it('modo fast usa -ss antes de -i e -c copy', () => {
    const s = { ...DEFAULT_EXPORT_SETTINGS, videoCodec: 'copy' as const }
    const plan = buildExportPlan(media, seg, s, '/out/clip.mp4')
    expect(plan.resolvedMode).toBe('fast')
    const ssIdx = plan.args.indexOf('-ss')
    const iIdx = plan.args.indexOf('-i')
    expect(ssIdx).toBeGreaterThan(-1)
    expect(ssIdx).toBeLessThan(iIdx)
    expect(plan.args).toContain('copy')
    expect(plan.args).toContain('10.000000')
  })

  it('modo precise coloca seek após -i e codifica h264', () => {
    const s = { ...DEFAULT_EXPORT_SETTINGS, mode: 'precise' as const }
    const plan = buildExportPlan(media, seg, s, '/out/clip.mp4')
    expect(plan.resolvedMode).toBe('precise')
    expect(plan.args).toContain('libx264')
    expect(plan.args).toContain('-crf')
    expect(plan.args).toContain('-movflags')
  })

  it('aplica filtro de escala para resolução menor', () => {
    const s = { ...DEFAULT_EXPORT_SETTINGS, mode: 'precise' as const, resolution: '720p' as const }
    const plan = buildExportPlan(media, seg, s, '/out/clip.mp4')
    const vfIdx = plan.args.indexOf('-vf')
    expect(vfIdx).toBeGreaterThan(-1)
    expect(plan.args[vfIdx + 1]).toContain('scale=-2:720')
  })

  it('não amplia resolução quando origem é menor', () => {
    const small = { ...media, height: 480 }
    const s = { ...DEFAULT_EXPORT_SETTINGS, mode: 'precise' as const, resolution: '1080p' as const }
    const plan = buildExportPlan(small, seg, s, '/out/clip.mp4')
    const vfIdx = plan.args.indexOf('-vf')
    if (vfIdx >= 0) {
      expect(plan.args[vfIdx + 1]).not.toContain('1080')
    }
  })

  it('crop central para 9:16 gera crop e scale', () => {
    const s = {
      ...DEFAULT_EXPORT_SETTINGS,
      mode: 'precise' as const,
      aspectPreset: 'vertical-9x16-1080' as const,
      cropMode: 'center' as const
    }
    const plan = buildExportPlan(media, seg, s, '/out/clip.mp4')
    const vfIdx = plan.args.indexOf('-vf')
    expect(plan.args[vfIdx + 1]).toContain('crop=')
    expect(plan.args[vfIdx + 1]).toContain('scale=1080:1920')
  })

  it('remove áudio com -an', () => {
    const s = { ...DEFAULT_EXPORT_SETTINGS, mode: 'precise' as const, audioMode: 'remove' as const }
    const plan = buildExportPlan(media, seg, s, '/out/clip.mp4')
    expect(plan.args).toContain('-an')
  })

  it('volume gera filtro -af', () => {
    const s = { ...DEFAULT_EXPORT_SETTINGS, mode: 'precise' as const, volumePercent: 50 }
    const plan = buildExportPlan(media, seg, s, '/out/clip.mp4')
    const afIdx = plan.args.indexOf('-af')
    expect(afIdx).toBeGreaterThan(-1)
    expect(plan.args[afIdx + 1]).toContain('volume=0.500')
  })

  it('webm usa libvpx-vp9 e libopus', () => {
    const s = {
      ...DEFAULT_EXPORT_SETTINGS,
      mode: 'precise' as const,
      container: 'webm' as const,
      videoCodec: 'h264' as const
    }
    const plan = buildExportPlan(media, seg, s, '/out/clip.webm')
    expect(plan.args).toContain('libvpx-vp9')
    expect(plan.args).toContain('libopus')
  })
})

describe('expandNameTemplate', () => {
  const ctx = { name: 'podcast', index: 3, startUs: secondsToUs(65), endUs: secondsToUs(95), src: 'ep01' }
  it('expande tokens', () => {
    expect(expandNameTemplate('{name}_{index}', ctx)).toBe('podcast_003')
    expect(expandNameTemplate('{src}_{name}', ctx)).toBe('ep01_podcast')
    expect(expandNameTemplate('{name}_{start}', ctx)).toContain('01m05.000s')
  })
  it('sem tokens devolve template literal', () => {
    expect(expandNameTemplate('fixo', ctx)).toBe('fixo')
  })
})
