import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { probeFile } from '../../packages/media-engine/ffprobe'
import { buildExportPlan } from '../../packages/export-engine/exportPlan'
import { runFfmpeg } from '../../packages/media-engine/ffmpeg'
import { ffmpegPath } from '../../packages/media-engine/bin'
import { DEFAULT_EXPORT_SETTINGS, secondsToUs } from '../../packages/shared-types/types'

/**
 * Teste de integração REAL: gera um vídeo sintético com ffmpeg,
 * analisa com ffprobe e exporta cortes (copy + reencode), validando
 * os arquivos resultantes de novo com ffprobe.
 */
let dir: string
let src: string

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipforge-test-'))
  src = path.join(dir, 'src.mp4')
  // 12s de vídeo testsrc 640x360 30fps + tom de áudio
  execFileSync(ffmpegPath(), [
    '-hide_banner', '-y',
    '-f', 'lavfi', '-i', 'testsrc=duration=12:size=640x360:rate=30',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=12',
    '-c:v', 'libx264', '-g', '30', '-c:a', 'aac',
    '-pix_fmt', 'yuv420p',
    src
  ])
}, 60_000)

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

describe('ffprobe real', () => {
  it('lê metadados do vídeo gerado', async () => {
    const info = await probeFile(src)
    expect(info.valid).toBe(true)
    expect(info.videoCodec).toBe('h264')
    expect(info.width).toBe(640)
    expect(info.height).toBe(360)
    expect(info.hasAudio).toBe(true)
    expect(info.fpsAvg).toBeCloseTo(30, 0)
    expect(info.durationUs).toBeGreaterThan(secondsToUs(11))
    expect(info.browserPlayable).toBe(true)
  })

  it('detecta arquivo corrompido', async () => {
    const bad = path.join(dir, 'bad.mp4')
    fs.writeFileSync(bad, Buffer.from('isso não é um vídeo'))
    const info = await probeFile(bad)
    expect(info.valid).toBe(false)
    expect(info.error).toBeTruthy()
  })
})

describe('exportação real', () => {
  it('stream copy produz arquivo válido', async () => {
    const media = await probeFile(src)
    const out = path.join(dir, 'copy.mp4')
    const plan = buildExportPlan(
      media,
      { startUs: secondsToUs(2), endUs: secondsToUs(8) },
      { ...DEFAULT_EXPORT_SETTINGS, videoCodec: 'copy' },
      out
    )
    expect(plan.resolvedMode).toBe('fast')
    const handle = runFfmpeg(plan.args)
    const { code } = await handle.done
    expect(code).toBe(0)
    const result = await probeFile(out)
    expect(result.valid).toBe(true)
    // copy por keyframes pode exceder um pouco os limites
    expect(result.durationUs).toBeGreaterThan(secondsToUs(5))
    expect(result.durationUs).toBeLessThan(secondsToUs(9))
    expect(result.videoCodec).toBe('h264')
  }, 60_000)

  it('reencode preciso produz duração exata', async () => {
    const media = await probeFile(src)
    const out = path.join(dir, 'precise.mp4')
    const plan = buildExportPlan(
      media,
      { startUs: secondsToUs(3), endUs: secondsToUs(7) },
      { ...DEFAULT_EXPORT_SETTINGS, mode: 'precise' },
      out
    )
    expect(plan.resolvedMode).toBe('precise')
    const progressSeen: number[] = []
    const handle = runFfmpeg(plan.args, { progress: (p) => progressSeen.push(p.outTimeUs) })
    const { code } = await handle.done
    expect(code).toBe(0)
    const result = await probeFile(out)
    expect(result.valid).toBe(true)
    expect(result.durationUs).toBeGreaterThan(secondsToUs(3.5))
    expect(result.durationUs).toBeLessThan(secondsToUs(4.5))
    expect(progressSeen.length).toBeGreaterThan(0)
  }, 60_000)

  it('reencode com escala 9:16 gera dimensões corretas', async () => {
    const media = await probeFile(src)
    const out = path.join(dir, 'vertical.mp4')
    const plan = buildExportPlan(
      media,
      { startUs: secondsToUs(1), endUs: secondsToUs(3) },
      {
        ...DEFAULT_EXPORT_SETTINGS,
        mode: 'precise',
        aspectPreset: 'vertical-9x16-720',
        cropMode: 'center'
      },
      out
    )
    const { code } = await runFfmpeg(plan.args).done
    expect(code).toBe(0)
    const result = await probeFile(out)
    expect(result.width).toBe(720)
    expect(result.height).toBe(1280)
  }, 60_000)

  it('exportação sem áudio omite faixa de áudio', async () => {
    const media = await probeFile(src)
    const out = path.join(dir, 'noaudio.mp4')
    const plan = buildExportPlan(
      media,
      { startUs: secondsToUs(1), endUs: secondsToUs(3) },
      { ...DEFAULT_EXPORT_SETTINGS, mode: 'precise', audioMode: 'remove' },
      out
    )
    const { code } = await runFfmpeg(plan.args).done
    expect(code).toBe(0)
    const result = await probeFile(out)
    expect(result.hasAudio).toBe(false)
  }, 60_000)
})
