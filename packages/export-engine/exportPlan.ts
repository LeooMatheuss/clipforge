import { sanitizeFileName } from '@core/paths'
import {
  usToSeconds,
  type ExportSettings,
  type MediaInfo,
  type Segment
} from '@shared-types/types'

export interface ExportPlan {
  args: string[]
  resolvedMode: 'fast' | 'precise'
  reason: string
}

const RESOLUTION_HEIGHTS: Record<string, number> = {
  '2160p': 2160,
  '1440p': 1440,
  '1080p': 1080,
  '720p': 720,
  '480p': 480
}

const QUALITY_CRF: Record<string, { h264: number; h265: number; vp9: number }> = {
  fast: { h264: 28, h265: 32, vp9: 36 },
  saver: { h264: 30, h265: 34, vp9: 38 },
  balanced: { h264: 23, h265: 28, vp9: 32 },
  high: { h264: 18, h265: 23, vp9: 28 }
}

const ASPECT_DIMENSIONS: Record<string, [number, number]> = {
  'vertical-9x16-1080': [1080, 1920],
  'vertical-9x16-720': [720, 1280],
  'horizontal-16x9-1080': [1920, 1080],
  'horizontal-16x9-720': [1280, 720],
  'square-1x1-1080': [1080, 1080],
  'portrait-4x5-1080': [1080, 1350]
}

/** Codec efetivo a usar dado container + preferência. */
export function resolveCodec(settings: ExportSettings): 'libx264' | 'libx265' | 'libvpx-vp9' | 'copy' {
  if (settings.videoCodec === 'copy') return 'copy'
  if (settings.container === 'webm') return 'libvpx-vp9'
  if (settings.videoCodec === 'h265') return 'libx265'
  return 'libx264'
}

/** Fast (stream copy) é possível quando nenhum filtro/recodificação é exigido. */
export function canStreamCopy(settings: ExportSettings, media: MediaInfo): { ok: boolean; reason: string } {
  if (settings.mode === 'precise') return { ok: false, reason: 'Modo preciso exige reencodificação.' }
  if (settings.videoCodec !== 'copy' && settings.videoCodec !== codecOf(media.videoCodec)) {
    return { ok: false, reason: 'Codec de saída difere do original.' }
  }
  if (settings.resolution !== 'original' || settings.aspectPreset !== 'original') {
    return { ok: false, reason: 'Mudança de resolução/enquadramento exige filtros de vídeo.' }
  }
  if (settings.fps !== 'original') return { ok: false, reason: 'Mudança de FPS exige reencodificação.' }
  if (settings.audioMode !== 'preserve' || settings.volumePercent !== 100 || settings.normalizeAudio) {
    return { ok: false, reason: 'Alteração de áudio exige reencodificação.' }
  }
  // container compatível com o codec original
  if (settings.container === 'webm' && !['vp8', 'vp9', 'av1'].includes(media.videoCodec)) {
    return { ok: false, reason: 'WEBM não aceita o codec de vídeo original.' }
  }
  if (settings.container === 'mp4' && !['h264', 'hevc', 'mpeg4', 'av1', 'h265'].includes(media.videoCodec)) {
    return { ok: false, reason: 'MP4 não aceita o codec de vídeo original sem conversão.' }
  }
  return { ok: true, reason: 'Corte sem reencodificação (limitado a keyframes).' }
}

function codecOf(codec: string): 'h264' | 'h265' | 'vp9' {
  if (codec === 'hevc' || codec === 'h265') return 'h265'
  if (codec === 'vp9') return 'vp9'
  return 'h264'
}

/** Monta a cadeia -vf para a exportação precisa. */
function buildVideoFilters(settings: ExportSettings, media: MediaInfo): string[] {
  const filters: string[] = []

  // resolução
  if (settings.resolution === 'custom' && settings.customWidth && settings.customHeight) {
    filters.push(`scale=${settings.customWidth}:${settings.customHeight}`)
  } else if (settings.resolution !== 'original') {
    const targetH = RESOLUTION_HEIGHTS[settings.resolution]
    // não ampliar sem autorização: mantém original se origem menor
    if (targetH && media.height > targetH) {
      filters.push(`scale=-2:${targetH}`)
    }
  }

  // enquadramento (crop) por preset de aspecto
  if (settings.aspectPreset !== 'original') {
    const [tw, th] = ASPECT_DIMENSIONS[settings.aspectPreset] ?? [0, 0]
    if (tw && th) {
      const srcW = media.rotation === 90 || media.rotation === 270 ? media.height : media.width
      const srcH = media.rotation === 90 || media.rotation === 270 ? media.width : media.height
      const targetRatio = tw / th
      const srcRatio = srcW / srcH
      if (settings.cropMode === 'center') {
        if (srcRatio > targetRatio) {
          const cw = Math.floor((srcH * targetRatio) / 2) * 2
          filters.push(`crop=${cw}:${srcH}`)
        } else {
          const ch = Math.floor((srcW / targetRatio) / 2) * 2
          filters.push(`crop=${srcW}:${ch}`)
        }
        filters.push(`scale=${tw}:${th}`)
      } else if (settings.cropMode === 'custom' && settings.cropRegion) {
        const r = settings.cropRegion
        const cw = Math.max(2, Math.floor(srcW * r.w / 2) * 2)
        const ch = Math.max(2, Math.floor(srcH * r.h / 2) * 2)
        const cx = Math.floor(srcW * r.x)
        const cy = Math.floor(srcH * r.y)
        filters.push(`crop=${cw}:${ch}:${cx}:${cy}`)
        filters.push(`scale=${tw}:${th}`)
      } else {
        // 'original': letterbox/pillarbox para o aspecto alvo
        filters.push(`scale=${tw}:${th}:force_original_aspect_ratio=decrease`)
        filters.push(`pad=${tw}:${th}:(ow-iw)/2:(oh-ih)/2:black`)
      }
    }
  }

  if (settings.fps !== 'original') {
    filters.push(`fps=${settings.fps}`)
  }
  return filters
}

/** Monta a cadeia -af para a exportação precisa. */
function buildAudioFilters(settings: ExportSettings): string[] {
  const filters: string[] = []
  if (settings.volumePercent !== 100) {
    filters.push(`volume=${(settings.volumePercent / 100).toFixed(3)}`)
  }
  if (settings.normalizeAudio) {
    filters.push('loudnorm=I=-16:LRA=11:TP=-1.5')
  }
  return filters
}

/**
 * Gera os argumentos ffmpeg para exportar um segmento.
 * Sem shell: tudo como array de args para spawn().
 */
export function buildExportPlan(
  media: MediaInfo,
  segment: Pick<Segment, 'startUs' | 'endUs'>,
  settings: ExportSettings,
  outputPath: string
): ExportPlan {
  const startSec = usToSeconds(segment.startUs).toFixed(6)
  const endSec = usToSeconds(segment.endUs).toFixed(6)
  const copy = canStreamCopy(settings, media)
  const resolvedMode: 'fast' | 'precise' = settings.mode === 'precise' ? 'precise' : copy.ok ? 'fast' : 'precise'

  const args: string[] = ['-hide_banner', '-y']

  if (resolvedMode === 'fast') {
    // seek rápido antes do input; limitado ao keyframe anterior
    args.push('-ss', startSec, '-to', endSec)
  }
  args.push('-i', media.path)

  if (resolvedMode === 'precise') {
    // seek após input = preciso por frame (decodifica e busca)
    args.push('-ss', startSec, '-to', endSec)
  }

  if (resolvedMode === 'fast') {
    args.push('-map', '0')
    if (settings.audioTrackIndex !== undefined && media.audioTracks.length > 1) {
      // mantém vídeo + faixa escolhida
      args.length = 0
      args.push('-hide_banner', '-y', '-ss', startSec, '-to', endSec, '-i', media.path)
      args.push('-map', '0:v:0', '-map', `0:${settings.audioTrackIndex}`)
    }
    args.push('-c', 'copy')
  } else {
    // vídeo
    if (settings.videoCodec === 'copy') {
      args.push('-c:v', 'copy')
    } else {
      const codec = resolveCodec(settings)
      args.push('-c:v', codec)
      const crf = settings.quality === 'custom' ? settings.crf ?? 23 : QUALITY_CRF[settings.quality]?.[codec.replace(/^lib/, '').replace('x264', 'h264').replace('x265', 'h265').replace('vpx-vp9', 'vp9') as 'h264'] ?? 23
      if (codec === 'libvpx-vp9') {
        args.push('-crf', String(crf), '-b:v', '0')
      } else if (settings.videoBitrateKbps) {
        args.push('-b:v', `${settings.videoBitrateKbps}k`)
      } else {
        args.push('-crf', String(crf))
      }
      args.push('-preset', settings.quality === 'fast' ? 'veryfast' : settings.quality === 'high' ? 'slow' : 'medium')
      if (codec !== 'libvpx-vp9') args.push('-pix_fmt', 'yuv420p')
    }

    const vfilters = buildVideoFilters(settings, media)
    if (vfilters.length) args.push('-vf', vfilters.join(','))

    // áudio
    if (settings.audioMode === 'remove' || !media.hasAudio) {
      args.push('-an')
    } else {
      if (settings.audioTrackIndex !== undefined && media.audioTracks.length > 1) {
        args.push('-map', '0:v:0', '-map', `0:${settings.audioTrackIndex}`)
      }
      if (settings.audioMode === 'preserve' && settings.container !== 'webm') {
        // preserva se possível; se há filtros de áudio precisa recodificar
        const afilters = buildAudioFilters(settings)
        if (afilters.length) {
          args.push('-c:a', 'aac', '-b:a', `${settings.audioBitrateKbps}k`, '-af', afilters.join(','))
        } else {
          args.push('-c:a', 'copy')
        }
      } else {
        args.push('-c:a', settings.container === 'webm' ? 'libopus' : 'aac', '-b:a', `${settings.audioBitrateKbps}k`)
        const afilters = buildAudioFilters(settings)
        if (afilters.length) args.push('-af', afilters.join(','))
      }
    }
  }

  if (settings.container === 'mp4') args.push('-movflags', '+faststart')
  args.push('-progress', 'pipe:1', '-nostats', outputPath)

  return {
    args,
    resolvedMode,
    reason:
      resolvedMode === 'fast'
        ? copy.reason
        : settings.mode === 'precise'
          ? 'Modo preciso: reencodificação para corte exato por frame.'
          : copy.reason
  }
}

/** Expande o template de nome de arquivo. */
export function expandNameTemplate(
  template: string,
  ctx: { name: string; index: number; startUs: number; endUs: number; src: string }
): string {
  const fmtTime = (us: number) => {
    const s = usToSeconds(us)
    const m = Math.floor(s / 60)
    const sec = (s % 60).toFixed(3)
    return `${String(m).padStart(2, '0')}m${sec.padStart(6, '0')}s`
  }
  const date = new Date().toISOString().slice(0, 10)
  const expanded = template
    .replaceAll('{name}', ctx.name || 'clip')
    .replaceAll('{index}', String(ctx.index).padStart(3, '0'))
    .replaceAll('{src}', ctx.src)
    .replaceAll('{start}', fmtTime(ctx.startUs))
    .replaceAll('{end}', fmtTime(ctx.endUs))
    .replaceAll('{date}', date)
  // sanitiza aqui para que o preview (estimateName) e o arquivo real
  // (uniqueOutputPath) produzam exatamente o mesmo nome
  return sanitizeFileName(expanded)
}
