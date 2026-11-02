import os from 'node:os'
import { detectHwEncoders } from '@media-engine/ffmpeg'
import { ffmpegPath, ffprobePath, ffmpegVersion } from '@media-engine/bin'
import type { HardwareInfo } from '@shared-types/types'

/** Detecta o hardware disponível para processamento e os binários resolvidos. */
export function getHardwareInfo(): HardwareInfo {
  return {
    cpuModel: os.cpus()[0]?.model ?? 'desconhecido',
    cpuCores: os.cpus().length,
    totalMemMb: Math.round(os.totalmem() / 1024 / 1024),
    freeMemMb: Math.round(os.freemem() / 1024 / 1024),
    platform: os.platform(),
    hwEncoders: detectHwEncoders(),
    ffmpegPath: ffmpegPath(),
    ffprobePath: ffprobePath(),
    ffmpegVersion: ffmpegVersion()
  }
}
