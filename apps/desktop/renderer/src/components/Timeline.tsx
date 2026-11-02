import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { api } from '../api'
import { formatShort, formatUs } from '@timeline/time'
import { snapToNearestKeyframe } from '@timeline/analysis'
import { secondsToUs, usToSeconds, type Segment } from '@shared-types/types'
import type { PlayerHandle } from './Player'

interface Props {
  player: React.RefObject<PlayerHandle | null>
}

const SEGMENT_COLORS = [
  '#6366f1', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#fb923c', '#4ade80'
]

export default function Timeline({ player }: Props) {
  const {
    currentMediaId,
    media,
    thumbnails,
    waveform,
    playheadUs,
    segments,
    selectedSegmentId,
    markInUs,
    markOutUs,
    setSelectedSegment,
    setSegments,
    persistSegments,
    setMarks,
    setPlayhead,
    settings
  } = useStore()
  const scrollRef = useRef<HTMLDivElement>(null)
  const waveCanvasRef = useRef<HTMLCanvasElement>(null)
  const [pxPerSec, setPxPerSec] = useState(60)
  const keyframesRef = useRef<number[]>([])
  const [drag, setDrag] = useState<
    | { kind: 'playhead' }
    | { kind: 'edge'; segId: string; edge: 'start' | 'end' }
    | { kind: 'mark'; which: 'in' | 'out' }
    | null
  >(null)

  const current = media.find((m) => m.id === currentMediaId)

  // keyframes para snap (buscados sob demanda quando a opção está ativa)
  useEffect(() => {
    keyframesRef.current = []
    if (!currentMediaId || !settings?.snapToKeyframes) return
    void api.getKeyframes(currentMediaId).then((kfs) => {
      keyframesRef.current = kfs
    })
  }, [currentMediaId, settings?.snapToKeyframes])

  const durationUs = current?.durationUs ?? 0
  const durationSec = Math.max(0.001, usToSeconds(durationUs))
  const width = Math.ceil(durationSec * pxPerSec)
  const mediaSegments = useMemo(
    () => segments.filter((s) => s.mediaId === currentMediaId),
    [segments, currentMediaId]
  )

  // desenha a waveform no canvas
  useEffect(() => {
    const canvas = waveCanvasRef.current
    if (!canvas || !waveform || !current) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    canvas.width = width
    canvas.height = 48
    ctx.clearRect(0, 0, width, canvas.height)
    ctx.fillStyle = '#6366f1'
    const peaks = waveform.peaks
    const totalSec = usToSeconds(current.durationUs)
    for (let x = 0; x < width; x++) {
      const t = x / pxPerSec
      const idx = Math.floor(t * waveform.peaksPerSecond)
      const peak = peaks[Math.min(idx, peaks.length - 1)] ?? 0
      const h = Math.max(1, peak * (canvas.height - 4))
      ctx.fillRect(x, (canvas.height - h) / 2, 1, h)
    }
  }, [waveform, width, pxPerSec, current])

  // auto-scroll para manter playhead visível
  useEffect(() => {
    const el = scrollRef.current
    if (!el || drag) return
    const x = (playheadUs / 1e6) * pxPerSec
    if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - 40) {
      el.scrollLeft = Math.max(0, x - 60)
    }
  }, [playheadUs, pxPerSec, drag])

  const posToUs = (clientX: number): number => {
    const el = scrollRef.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    const x = clientX - rect.left + el.scrollLeft - 8 // 8px padding
    return Math.max(0, Math.min(durationUs, Math.round((x / pxPerSec) * 1e6)))
  }

  /** aplica snap ao keyframe mais próximo (raio ~8px) quando habilitado */
  const snap = (us: number): number => {
    if (!settings?.snapToKeyframes || keyframesRef.current.length === 0) return us
    return snapToNearestKeyframe(us, keyframesRef.current, Math.round((8 / pxPerSec) * 1e6))
  }

  // drag global
  useEffect(() => {
    if (!drag) return
    const onMove = (e: MouseEvent) => {
      const us = posToUs(e.clientX)
      if (drag.kind === 'playhead') {
        player.current?.seekUs(us)
      } else if (drag.kind === 'mark') {
        const snapped = snap(us)
        if (drag.which === 'in') setMarks(snapped, markOutUs)
        else setMarks(markInUs, snapped)
      } else {
        const snapped = snap(us)
        const segs = segments.map((s) => {
          if (s.id !== drag.segId) return s
          const minLen = 100_000 // 100ms mínimo
          if (drag.edge === 'start') {
            return { ...s, startUs: Math.max(0, Math.min(snapped, s.endUs - minLen)) }
          }
          return { ...s, endUs: Math.min(durationUs, Math.max(snapped, s.startUs + minLen)) }
        })
        setSegments(segs)
      }
    }
    const onUp = () => {
      setDrag(null)
      if (drag.kind === 'edge') void persistSegments()
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag, segments, markInUs, markOutUs, durationUs])

  // ticks da régua
  const ticks = useMemo(() => {
    const targetPx = 90
    const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600]
    const step = steps.find((s) => s * pxPerSec >= targetPx) ?? 900
    const arr: { us: number; label: string }[] = []
    for (let t = 0; t <= durationSec; t += step) {
      arr.push({ us: Math.round(t * 1e6), label: formatShort(Math.round(t * 1e6)) })
    }
    return arr
  }, [durationSec, pxPerSec])

  if (!current) {
    return (
      <div className="h-full flex items-center justify-center text-zinc-600 text-sm">
        Selecione um vídeo para ver a timeline
      </div>
    )
  }

  const playheadX = (playheadUs / 1e6) * pxPerSec
  const markInX = markInUs !== null ? (markInUs / 1e6) * pxPerSec : null
  const markOutX = markOutUs !== null ? (markOutUs / 1e6) * pxPerSec : null

  return (
    <div className="h-full flex flex-col bg-surface-850 border-t border-surface-700">
      {/* barra de ferramentas da timeline */}
      <div className="flex items-center gap-3 px-3 py-1.5 border-b border-surface-700 text-[11px] text-zinc-400">
        <span>Zoom</span>
        <input
          type="range"
          min={10}
          max={600}
          value={pxPerSec}
          onChange={(e) => setPxPerSec(Number(e.target.value))}
          className="w-32 accent-accent"
        />
        <div className="flex-1" />
        <span>
          In: <b className="text-emerald-400 font-mono">{markInUs !== null ? formatUs(markInUs) : '—'}</b>
        </span>
        <span>
          Out: <b className="text-rose-400 font-mono">{markOutUs !== null ? formatUs(markOutUs) : '—'}</b>
        </span>
        {settings?.snapToKeyframes && <span className="text-amber-400/80">snap: keyframes</span>}
        <span className="text-zinc-600">|</span>
        <span className="text-zinc-500">Espaço play · I/O marcar · arraste as bordas dos clipes</span>
      </div>

      {/* área rolável */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-x-auto overflow-y-hidden relative"
        onMouseDown={(e) => {
          // busca em qualquer ponto que não seja um elemento arrastável
          if (!(e.target as HTMLElement).closest('[data-drag]')) {
            player.current?.seekUs(posToUs(e.clientX))
            setDrag({ kind: 'playhead' })
          }
        }}
      >
        <div className="relative h-full" style={{ width: width + 16, paddingLeft: 8 }} data-track="bg">
          {/* régua */}
          <div className="h-5 relative border-b border-surface-700" data-track="bg">
            {ticks.map((t) => (
              <div key={t.us} className="absolute top-0 h-full" style={{ left: (t.us / 1e6) * pxPerSec }}>
                <div className="w-px h-2 bg-zinc-600" />
                <div className="text-[9px] text-zinc-500 font-mono">{t.label}</div>
              </div>
            ))}
          </div>

          {/* thumbnails */}
          <div className="h-14 relative overflow-hidden" data-track="bg">
            {thumbnails?.tiles.map((t) => (
              <img
                key={t.startUs}
                src={t.url}
                draggable={false}
                className="absolute top-1 h-12 rounded opacity-80"
                style={{ left: (t.startUs / 1e6) * pxPerSec, width: (thumbnails.intervalUs / 1e6) * pxPerSec }}
                alt=""
              />
            ))}
            {/* regiões dos segmentos sobre thumbnails */}
            {mediaSegments.map((s, i) => (
              <div
                key={s.id}
                className={`absolute top-0 h-full border-y-2 transition-colors ${
                  selectedSegmentId === s.id ? 'z-10' : 'z-0'
                }`}
                style={{
                  left: (s.startUs / 1e6) * pxPerSec,
                  width: ((s.endUs - s.startUs) / 1e6) * pxPerSec,
                  borderColor: SEGMENT_COLORS[i % SEGMENT_COLORS.length],
                  backgroundColor: `${SEGMENT_COLORS[i % SEGMENT_COLORS.length]}22`
                }}
                onMouseDown={(e) => {
                  e.stopPropagation()
                  setSelectedSegment(s.id)
                }}
                title={s.name}
              >
                {/* handles de borda */}
                <div
                  data-drag
                  className="absolute left-0 top-0 w-2 h-full cursor-ew-resize hover:bg-white/30"
                  onMouseDown={(e) => {
                    e.stopPropagation()
                    setSelectedSegment(s.id)
                    setDrag({ kind: 'edge', segId: s.id, edge: 'start' })
                  }}
                />
                <div
                  data-drag
                  className="absolute right-0 top-0 w-2 h-full cursor-ew-resize hover:bg-white/30"
                  onMouseDown={(e) => {
                    e.stopPropagation()
                    setSelectedSegment(s.id)
                    setDrag({ kind: 'edge', segId: s.id, edge: 'end' })
                  }}
                />
              </div>
            ))}
          </div>

          {/* waveform */}
          <div className="h-12 relative border-t border-surface-700" data-track="bg">
            <canvas ref={waveCanvasRef} className="absolute top-0" style={{ height: 48 }} />
            {mediaSegments.map((s, i) => (
              <div
                key={`w-${s.id}`}
                className="absolute top-0 h-full pointer-events-none"
                style={{
                  left: (s.startUs / 1e6) * pxPerSec,
                  width: ((s.endUs - s.startUs) / 1e6) * pxPerSec,
                  backgroundColor: `${SEGMENT_COLORS[i % SEGMENT_COLORS.length]}11`
                }}
              />
            ))}
          </div>

          {/* marcadores in/out */}
          {markInX !== null && markInX < markOutX! && (
            <div
              className="absolute top-5 bottom-0 bg-emerald-500/10 border-x border-dashed border-emerald-500/50 pointer-events-none"
              style={{ left: markInX + 8, width: (markOutX ?? 0) - markInX }}
            />
          )}
          {markInX !== null && (
            <Marker x={markInX + 8} color="#34d399" label="I" onDown={() => setDrag({ kind: 'mark', which: 'in' })} />
          )}
          {markOutX !== null && (
            <Marker x={markOutX + 8} color="#fb7185" label="O" onDown={() => setDrag({ kind: 'mark', which: 'out' })} />
          )}

          {/* playhead */}
          <div
            data-drag
            className="absolute top-0 bottom-0 w-px bg-white z-20 cursor-ew-resize"
            style={{ left: playheadX + 8 }}
            onMouseDown={(e) => {
              e.stopPropagation()
              setDrag({ kind: 'playhead' })
            }}
          >
            <div className="w-3 h-3 bg-white rotate-45 -ml-1.5 -mt-0.5" />
          </div>
        </div>
      </div>
    </div>
  )
}

function Marker({ x, color, label, onDown }: { x: number; color: string; label: string; onDown: () => void }) {
  return (
    <div
      data-drag
      className="absolute top-5 bottom-0 w-0.5 z-10 cursor-ew-resize"
      style={{ left: x, backgroundColor: color }}
      onMouseDown={(e) => {
        e.stopPropagation()
        onDown()
      }}
    >
      <div
        className="w-4 h-4 text-[9px] font-bold flex items-center justify-center text-black -ml-2 rounded-b"
        style={{ backgroundColor: color }}
      >
        {label}
      </div>
    </div>
  )
}
