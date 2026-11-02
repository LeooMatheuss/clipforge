import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
  Maximize,
  Repeat
} from 'lucide-react'
import { useStore } from '../store'
import { formatUs } from '@timeline/time'
import { secondsToUs, usToSeconds } from '@shared-types/types'

export interface PlayerHandle {
  seekUs: (us: number) => void
  togglePlay: () => void
  stepFrames: (frames: number) => void
  stepSeconds: (sec: number) => void
  video: HTMLVideoElement | null
}

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4]

const Player = forwardRef<PlayerHandle>(function Player(_, ref) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const {
    currentMediaId,
    mediaUrl,
    mediaTranscoded,
    media,
    playheadUs,
    setPlayhead,
    selectedSegmentId,
    segments
  } = useStore()
  const [playing, setPlaying] = useState(false)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [loopSegment, setLoopSegment] = useState(false)
  const current = media.find((m) => m.id === currentMediaId)
  const activeSegment = segments.find((s) => s.id === selectedSegmentId)

  useImperativeHandle(ref, () => ({
    video: videoRef.current,
    seekUs(us) {
      const v = videoRef.current
      if (!v) return
      v.currentTime = Math.max(0, Math.min(usToSeconds(us), v.duration || 0))
      setPlayhead(us)
    },
    togglePlay() {
      const v = videoRef.current
      if (!v) return
      if (v.paused) void v.play()
      else v.pause()
    },
    stepFrames(frames) {
      const v = videoRef.current
      const fps = current?.fpsAvg || 30
      if (!v) return
      v.currentTime += frames / fps
    },
    stepSeconds(sec) {
      const v = videoRef.current
      if (!v) return
      v.currentTime = Math.max(0, v.currentTime + sec)
    }
  }))

  // loop do segmento selecionado
  useEffect(() => {
    const v = videoRef.current
    if (!v || !loopSegment || !activeSegment) return
    const onTime = () => {
      const us = secondsToUs(v.currentTime)
      if (us >= activeSegment.endUs || us < activeSegment.startUs) {
        v.currentTime = usToSeconds(activeSegment.startUs)
      }
    }
    v.addEventListener('timeupdate', onTime)
    return () => v.removeEventListener('timeupdate', onTime)
  }, [loopSegment, activeSegment])

  return (
    <div ref={containerRef} className="flex flex-col bg-black rounded-lg overflow-hidden">
      <div className="relative flex-1 min-h-0 flex items-center justify-center">
        {mediaUrl ? (
          <video
            ref={videoRef}
            src={mediaUrl}
            className="max-h-full max-w-full"
            onTimeUpdate={(e) => setPlayhead(secondsToUs(e.currentTarget.currentTime))}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onClick={() => {
              const v = videoRef.current
              if (v) (v.paused ? void v.play() : v.pause())
            }}
          />
        ) : (
          <div className="text-zinc-600 text-sm py-24">
            {currentMediaId ? 'Carregando vídeo…' : 'Selecione um vídeo'}
          </div>
        )}
        {mediaTranscoded && (
          <div className="absolute top-2 left-2 text-[10px] bg-amber-900/80 text-amber-200 px-2 py-1 rounded">
            pré-visualização transcodificada (formato sem suporte nativo)
          </div>
        )}
      </div>

      {/* controles */}
      <div className="bg-surface-850 border-t border-surface-700 px-3 py-2">
        <div className="flex items-center gap-1">
          <button className="p-1.5 hover:bg-surface-700 rounded" title="-1s" onClick={() => {
            const v = videoRef.current
            if (v) v.currentTime = Math.max(0, v.currentTime - 1)
          }}>
            <SkipBack className="w-4 h-4" />
          </button>
          <button className="p-1.5 hover:bg-surface-700 rounded" title="frame anterior" onClick={() => {
            const fps = current?.fpsAvg || 30
            const v = videoRef.current
            if (v) v.currentTime -= 1 / fps
          }}>
            <StepBack className="w-4 h-4" />
          </button>
          <button
            className="p-2 bg-accent hover:bg-accent-hover rounded-full text-white mx-1"
            title="Play/Pause (Espaço)"
            onClick={() => {
              const v = videoRef.current
              if (v) (v.paused ? void v.play() : v.pause())
            }}
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button className="p-1.5 hover:bg-surface-700 rounded" title="próximo frame" onClick={() => {
            const fps = current?.fpsAvg || 30
            const v = videoRef.current
            if (v) v.currentTime += 1 / fps
          }}>
            <StepForward className="w-4 h-4" />
          </button>
          <button className="p-1.5 hover:bg-surface-700 rounded" title="+1s" onClick={() => {
            const v = videoRef.current
            if (v) v.currentTime += 1
          }}>
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            className={`p-1.5 rounded ml-2 ${loopSegment ? 'bg-accent/30 text-accent' : 'hover:bg-surface-700'}`}
            title="Loop do segmento selecionado"
            onClick={() => setLoopSegment((l) => !l)}
          >
            <Repeat className="w-4 h-4" />
          </button>

          <div className="flex-1" />

          <span className="text-xs font-mono text-zinc-400">
            {formatUs(playheadUs)} / {formatUs(current?.durationUs ?? 0)}
          </span>

          <select
            value={speed}
            onChange={(e) => {
              const s = Number(e.target.value)
              setSpeed(s)
              if (videoRef.current) videoRef.current.playbackRate = s
            }}
            className="ml-3 bg-surface-800 border border-surface-600 rounded text-xs px-1.5 py-1"
            title="Velocidade"
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}x
              </option>
            ))}
          </select>

          <button
            className="p-1.5 hover:bg-surface-700 rounded ml-2"
            onClick={() => {
              const m = !muted
              setMuted(m)
              if (videoRef.current) videoRef.current.muted = m
            }}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => {
              const v = Number(e.target.value)
              setVolume(v)
              if (videoRef.current) {
                videoRef.current.volume = v
                setMuted(false)
                videoRef.current.muted = false
              }
            }}
            className="w-16 accent-accent"
          />

          <button
            className="p-1.5 hover:bg-surface-700 rounded ml-2"
            title="Tela cheia"
            onClick={() => {
              const el = containerRef.current
              if (!el) return
              if (document.fullscreenElement) void document.exitFullscreen()
              else void el.requestFullscreen()
            }}
          >
            <Maximize className="w-4 h-4" />
          </button>
        </div>

        {current && (
          <div className="flex items-center gap-3 mt-1.5 text-[10px] text-zinc-500">
            <span className="truncate max-w-48">{current.fileName}</span>
            <span>
              {current.width}×{current.height}
              {current.rotation ? ` (rot. ${current.rotation}°)` : ''}
            </span>
            <span>{current.videoCodec}</span>
            <span>{current.fpsAvg.toFixed(2)} fps{current.variableFps ? ' (VFR)' : ''}</span>
            <span>{current.container.toUpperCase()}</span>
            {current.audioTracks.length > 1 && <span>{current.audioTracks.length} faixas de áudio</span>}
          </div>
        )}
      </div>
    </div>
  )
})

export default Player
