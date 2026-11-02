import { useEffect, useState } from 'react'
import { X, FolderOpen } from 'lucide-react'
import { useStore } from '../store'
import { api } from '../api'
import {
  DEFAULT_EXPORT_SETTINGS,
  type ExportSettings
} from '@shared-types/types'

export default function ExportDialog({ onClose }: { onClose: () => void }) {
  const { currentProject, currentMediaId, segments, settings, refreshJobs, setView, media } =
    useStore()
  const [cfg, setCfg] = useState<ExportSettings>(() => ({
    ...DEFAULT_EXPORT_SETTINGS,
    ...(settings?.defaultExportSettings ?? {})
  }))
  const [preview, setPreview] = useState<{ resolvedMode: string; reason: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const current = media.find((m) => m.id === currentMediaId)
  const mediaSegments = segments.filter((s) => s.mediaId === currentMediaId)

  const patch = (p: Partial<ExportSettings>) => setCfg((c) => ({ ...c, ...p }))

  // resolve modo efetivo
  useEffect(() => {
    if (!currentMediaId) return
    void api.resolvePreview(currentMediaId, cfg).then(setPreview)
  }, [cfg, currentMediaId])

  const [namePreview, setNamePreview] = useState('')
  useEffect(() => {
    const seg = mediaSegments[0]
    if (!seg || !current) {
      setNamePreview('')
      return
    }
    let alive = true
    void api
      .estimateName(cfg.nameTemplate, {
        name: seg.name,
        index: 1,
        startUs: seg.startUs,
        endUs: seg.endUs,
        src: current.fileName.replace(/\.[^.]+$/, '')
      })
      .then((n) => {
        if (alive) setNamePreview(`${n}.${cfg.container}`)
      })
    return () => {
      alive = false
    }
  }, [cfg.nameTemplate, cfg.container, mediaSegments, current])

  const canSubmit =
    mediaSegments.length > 0 && cfg.outputDir.trim().length > 0 && cfg.nameTemplate.trim().length > 0

  const submit = async () => {
    if (!currentProject || !canSubmit) return
    setBusy(true)
    try {
      await api.enqueueSegments(currentProject.id, mediaSegments, cfg, cfg.outputDir)
      await refreshJobs()
      await api.startQueue()
      onClose()
      setView('queue')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6" onClick={onClose}>
      <div
        className="bg-surface-850 border border-surface-700 rounded-xl w-full max-w-2xl max-h-full overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-surface-700">
          <h2 className="font-semibold text-sm">
            Exportar {mediaSegments.length} clipe(s) — {current?.fileName}
          </h2>
          <button onClick={onClose} className="p-1 hover:bg-surface-700 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4 text-xs">
          <Field label="Modo de corte">
            <select className="inp" value={cfg.mode} onChange={(e) => patch({ mode: e.target.value as ExportSettings['mode'] })}>
              <option value="auto">Automático (recomendado)</option>
              <option value="fast">Rápido (sem reencodificação)</option>
              <option value="precise">Preciso (reencodifica, frame-exato)</option>
            </select>
            {preview && (
              <p className="text-[10px] text-zinc-500 mt-1">
                → {preview.resolvedMode === 'fast' ? 'stream copy' : 'reencodificação'}: {preview.reason}
              </p>
            )}
          </Field>

          <Field label="Container">
            <select className="inp" value={cfg.container} onChange={(e) => patch({ container: e.target.value as ExportSettings['container'] })}>
              <option value="mp4">MP4 (H.264/AAC — máxima compatibilidade)</option>
              <option value="mov">MOV</option>
              <option value="mkv">MKV</option>
              <option value="webm">WEBM</option>
            </select>
          </Field>

          <Field label="Codec de vídeo">
            <select className="inp" value={cfg.videoCodec} onChange={(e) => patch({ videoCodec: e.target.value as ExportSettings['videoCodec'] })}>
              <option value="h264">H.264</option>
              <option value="h265">H.265 (arquivos menores)</option>
              <option value="copy">Copiar original</option>
            </select>
          </Field>

          <Field label="Resolução">
            <select className="inp" value={cfg.resolution} onChange={(e) => patch({ resolution: e.target.value as ExportSettings['resolution'] })}>
              <option value="original">Original</option>
              <option value="2160p">4K (2160p)</option>
              <option value="1440p">1440p</option>
              <option value="1080p">1080p</option>
              <option value="720p">720p</option>
              <option value="480p">480p</option>
              <option value="custom">Personalizado</option>
            </select>
            {cfg.resolution === 'custom' && (
              <div className="flex gap-2 mt-1">
                <input className="inp" placeholder="Largura" type="number" onChange={(e) => patch({ customWidth: Number(e.target.value) })} />
                <input className="inp" placeholder="Altura" type="number" onChange={(e) => patch({ customHeight: Number(e.target.value) })} />
              </div>
            )}
          </Field>

          <Field label="Formato (aspecto)">
            <select className="inp" value={cfg.aspectPreset} onChange={(e) => patch({ aspectPreset: e.target.value as ExportSettings['aspectPreset'] })}>
              <option value="original">Original</option>
              <option value="vertical-9x16-1080">Vertical 9:16 — 1080×1920</option>
              <option value="vertical-9x16-720">Vertical 9:16 — 720×1280</option>
              <option value="horizontal-16x9-1080">Horizontal 16:9 — 1920×1080</option>
              <option value="horizontal-16x9-720">Horizontal 16:9 — 1280×720</option>
              <option value="square-1x1-1080">Quadrado 1:1 — 1080×1080</option>
              <option value="portrait-4x5-1080">Retrato 4:5 — 1080×1350</option>
            </select>
            {cfg.aspectPreset !== 'original' && (
              <>
                <select
                  className="inp mt-1"
                  value={cfg.cropMode}
                  onChange={(e) => patch({ cropMode: e.target.value as ExportSettings['cropMode'] })}
                >
                  <option value="original">Preencher com barras (letterbox)</option>
                  <option value="center">Crop central</option>
                  <option value="custom">Crop personalizado</option>
                </select>
                {cfg.cropMode === 'custom' && (
                  <div className="grid grid-cols-4 gap-1 mt-1">
                    {(['x', 'y', 'w', 'h'] as const).map((k) => (
                      <label key={k} className="text-[9px] text-zinc-500">
                        {k.toUpperCase()}%
                        <input
                          className="inp w-full" type="number" min={0} max={100}
                          value={Math.round(((cfg.cropRegion?.[k] ?? (k === 'w' || k === 'h' ? 0.6 : 0.2)) * 100))}
                          onChange={(e) => {
                            const v = Math.max(0, Math.min(100, Number(e.target.value))) / 100
                            const base = cfg.cropRegion ?? { x: 0.2, y: 0.2, w: 0.6, h: 0.6 }
                            patch({ cropRegion: { ...base, [k]: v } })
                          }}
                        />
                      </label>
                    ))}
                  </div>
                )}
              </>
            )}
          </Field>

          <Field label="FPS">
            <select className="inp" value={cfg.fps} onChange={(e) => patch({ fps: e.target.value as ExportSettings['fps'] })}>
              <option value="original">Original</option>
              <option value="24">24</option>
              <option value="25">25</option>
              <option value="30">30</option>
              <option value="50">50</option>
              <option value="60">60</option>
            </select>
          </Field>

          <Field label="Qualidade">
            <select className="inp" value={cfg.quality} onChange={(e) => patch({ quality: e.target.value as ExportSettings['quality'] })}>
              <option value="fast">Rápido</option>
              <option value="saver">Econômico</option>
              <option value="balanced">Equilibrado</option>
              <option value="high">Alta qualidade</option>
              <option value="custom">Personalizado (CRF/bitrate)</option>
            </select>
            {cfg.quality === 'custom' && (
              <div className="flex gap-2 mt-1">
                <input className="inp" placeholder="CRF (ex: 23)" type="number" onChange={(e) => patch({ crf: Number(e.target.value) })} />
                <input className="inp" placeholder="Bitrate kbps (opcional)" type="number" onChange={(e) => patch({ videoBitrateKbps: Number(e.target.value) || undefined })} />
              </div>
            )}
          </Field>

          <Field label="Áudio">
            <select className="inp" value={cfg.audioMode} onChange={(e) => patch({ audioMode: e.target.value as ExportSettings['audioMode'] })}>
              <option value="preserve">Preservar</option>
              <option value="convert">Converter</option>
              <option value="remove">Remover áudio</option>
            </select>
            {current && current.audioTracks.length > 1 && (
              <select
                className="inp mt-1"
                value={cfg.audioTrackIndex ?? current.audioTracks[0].index}
                onChange={(e) => patch({ audioTrackIndex: Number(e.target.value) })}
              >
                {current.audioTracks.map((t) => (
                  <option key={t.index} value={t.index}>
                    Faixa {t.index} — {t.codec} {t.language ? `(${t.language})` : ''}
                  </option>
                ))}
              </select>
            )}
            <div className="flex items-center gap-2 mt-1">
              <span className="text-zinc-500">Volume</span>
              <input
                type="range" min={0} max={200} value={cfg.volumePercent}
                onChange={(e) => patch({ volumePercent: Number(e.target.value) })}
                className="flex-1 accent-accent"
              />
              <span className="w-10 text-right">{cfg.volumePercent}%</span>
            </div>
            <label className="flex items-center gap-1.5 mt-1 text-zinc-400">
              <input type="checkbox" checked={cfg.normalizeAudio} onChange={(e) => patch({ normalizeAudio: e.target.checked })} className="accent-accent" />
              Normalizar loudness (-16 LUFS)
            </label>
            <input
              className="inp mt-1" placeholder="Bitrate áudio kbps" type="number"
              value={cfg.audioBitrateKbps}
              onChange={(e) => patch({ audioBitrateKbps: Number(e.target.value) })}
            />
          </Field>

          <Field label="Destino">
            <div className="flex gap-2">
              <input className="inp flex-1" value={cfg.outputDir} onChange={(e) => patch({ outputDir: e.target.value })} placeholder="Pasta de saída" />
              <button
                className="px-2 bg-surface-700 hover:bg-surface-600 rounded"
                onClick={async () => {
                  const dir = await api.pickOutputDir()
                  if (dir) patch({ outputDir: dir })
                }}
              >
                <FolderOpen className="w-4 h-4" />
              </button>
            </div>
          </Field>

          <Field label="Legendas">
            <label className="flex items-center gap-1.5 text-zinc-400">
              <input type="checkbox" checked={!!cfg.exportSrt} onChange={(e) => patch({ exportSrt: e.target.checked })} className="accent-accent" />
              Gerar .srt com os tempos dos clipes ao lado dos vídeos
            </label>
          </Field>

          <Field label="Nome do arquivo">
            <input
              className="inp"
              value={cfg.nameTemplate}
              onChange={(e) => patch({ nameTemplate: e.target.value })}
              placeholder="{name}_{index}"
            />
            <p className="text-[10px] text-zinc-500 mt-1">
              Tokens: {'{name} {index} {src} {start} {end} {date}'}
            </p>
            {namePreview && <p className="text-[10px] text-emerald-400 mt-0.5">→ {namePreview}</p>}
          </Field>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-surface-700">
          <button onClick={onClose} className="px-4 py-2 text-xs text-zinc-400 hover:text-zinc-200">
            Cancelar
          </button>
          <button
            onClick={() => void submit()}
            disabled={!canSubmit || busy}
            className="px-5 py-2 bg-accent hover:bg-accent-hover disabled:opacity-40 rounded text-sm font-medium text-white"
          >
            {busy ? 'Adicionando…' : 'Adicionar à fila e processar'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-zinc-400 mb-1 font-medium">{label}</div>
      {children}
    </div>
  )
}
