import { useCallback, useEffect, useRef, useState } from 'react'
import { Film, FilePlus } from 'lucide-react'
import { useStore } from '../store'
import { api } from '../api'
import Player, { type PlayerHandle } from './Player'
import Timeline from './Timeline'
import ClipsPanel from './ClipsPanel'
import ExportDialog from './ExportDialog'
import { secondsToUs, usToSeconds, type Segment } from '@shared-types/types'
import { formatShort } from '@timeline/time'
import { splitSegmentAt } from '@timeline/segments'

export default function EditorView() {
  const {
    media,
    currentMediaId,
    currentProject,
    selectMedia,
    refreshMedia,
    segments,
    setSegments,
    persistSegments,
    selectedSegmentId,
    setMarks,
    playheadUs,
    markInUs,
    markOutUs,
    settings
  } = useStore()
  const playerRef = useRef<PlayerHandle>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const undoStack = useRef<Segment[][]>([])
  const redoStack = useRef<Segment[][]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  const snapshot = useCallback(() => {
    undoStack.current.push(segments)
    if (undoStack.current.length > 100) undoStack.current.shift()
    redoStack.current = []
  }, [segments])

  const undo = useCallback(() => {
    const prev = undoStack.current.pop()
    if (!prev) return
    redoStack.current.push(segments)
    setSegments(prev)
    void persistSegments()
  }, [segments, setSegments, persistSegments])

  const redo = useCallback(() => {
    const next = redoStack.current.pop()
    if (!next) return
    undoStack.current.push(segments)
    setSegments(next)
    void persistSegments()
  }, [segments, setSegments, persistSegments])

  const markIn = useCallback(() => {
    setMarks(playheadUs, markOutUs !== null && markOutUs > playheadUs ? markOutUs : null)
  }, [playheadUs, markOutUs, setMarks])

  const markOut = useCallback(() => {
    if (markInUs !== null && playheadUs > markInUs) setMarks(markInUs, playheadUs)
    else setMarks(markInUs, playheadUs)
  }, [playheadUs, markInUs, setMarks])

  // atalhos de teclado
  useEffect(() => {
    const isEditable = (el: EventTarget | null) =>
      el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)

    const onKey = (e: KeyboardEvent) => {
      if (isEditable(e.target) || exportOpen) return
      const map = settings?.shortcuts
      const code = e.ctrlKey || e.metaKey ? `Ctrl+${e.shiftKey ? 'Shift+' : ''}${e.code}` : e.shiftKey ? `Shift+${e.code}` : e.code
      const action = Object.entries(map ?? {}).find(([, v]) => v === code)?.[0]
      if (!action) return
      e.preventDefault()
      switch (action) {
        case 'playPause':
          playerRef.current?.togglePlay()
          break
        case 'markIn':
          markIn()
          break
        case 'markOut':
          markOut()
          break
        case 'splitSegment': {
          const next = splitSegmentAt(segments, selectedSegmentId ?? '', playheadUs)
          if (next) {
            snapshot()
            setSegments(next)
            void persistSegments()
          }
          break
        }
        case 'deleteSegment':
          if (selectedSegmentId) {
            snapshot()
            setSegments(segments.filter((s) => s.id !== selectedSegmentId))
            void persistSegments()
          }
          break
        case 'prevFrame':
          playerRef.current?.stepFrames(-1)
          break
        case 'nextFrame':
          playerRef.current?.stepFrames(1)
          break
        case 'seekBack':
          playerRef.current?.stepSeconds(-5)
          break
        case 'seekForward':
          playerRef.current?.stepSeconds(5)
          break
        case 'saveProject':
          void persistSegments()
          break
        case 'undo':
          undo()
          break
        case 'redo':
          redo()
          break
        case 'prevFrame':
          playerRef.current?.stepFrames(-1)
          break
        case 'nextFrame':
          playerRef.current?.stepFrames(1)
          break
        case 'seekBack':
          playerRef.current?.stepSeconds(-5)
          break
        case 'seekForward':
          playerRef.current?.stepSeconds(5)
          break
        case 'saveProject':
          void persistSegments()
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [exportOpen, settings, markIn, markOut, segments, selectedSegmentId, playheadUs, snapshot, undo, redo, setSegments, persistSegments])

  return (
    <div className="flex-1 flex min-h-0">
      {/* lista de mídias do projeto */}
      <div className="w-48 shrink-0 bg-surface-850 border-r border-surface-700 flex flex-col">
        <div className="px-3 py-2 border-b border-surface-700 flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400 truncate">
            {currentProject?.name ?? 'Sessão'}
          </span>
          <button
            className="p-1 hover:bg-surface-700 rounded"
            title="Importar para o projeto"
            onClick={async () => {
              await api.importPickFiles(currentProject?.id ?? null)
              await refreshMedia()
            }}
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {media.length === 0 && (
            <div className="p-3 text-[11px] text-zinc-500">
              Importe vídeos pelo botão acima ou arraste-os para a Biblioteca.
            </div>
          )}
          {media.map((m) => (
            <button
              key={m.id}
              onClick={() => void selectMedia(m.id)}
              className={`w-full text-left px-3 py-2 border-b border-surface-700/50 ${
                m.id === currentMediaId ? 'bg-accent/10 border-l-2 border-l-accent' : 'hover:bg-surface-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <Film className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <span className="text-[11px] truncate">{m.fileName}</span>
              </div>
              <div className="text-[9px] text-zinc-500 mt-0.5 ml-5">
                {formatShort(m.durationUs)} · {m.videoCodec}
                {m.missing && ' · ⚠ ausente'}
              </div>
            </button>
          ))}
        </div>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          multiple
          accept="video/*"
          onChange={async (e) => {
            const paths = Array.from(e.target.files ?? [])
              .map((f) => (f as File & { path?: string }).path ?? '')
              .filter(Boolean)
            if (paths.length) {
              await api.importPaths(paths, currentProject?.id ?? null)
              await refreshMedia()
            }
          }}
        />
      </div>

      {/* centro: player + timeline */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex-1 min-h-0 p-3">
          <Player ref={playerRef} />
        </div>
        <div className="h-56 shrink-0">
          <Timeline player={playerRef} />
        </div>
      </div>

      {/* painel de clipes */}
      <div className="w-72 shrink-0">
        <ClipsPanel player={playerRef} onExport={() => setExportOpen(true)} onMutate={snapshot} />
      </div>

      {exportOpen && <ExportDialog onClose={() => setExportOpen(false)} />}
    </div>
  )
}

export function usToPlayerTime(us: number): number {
  return usToSeconds(us)
}
export function playerTimeToUs(t: number): number {
  return secondsToUs(t)
}
