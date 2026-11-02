import { useRef, useState } from 'react'
import { Copy, Merge, Play, Plus, Scissors, Trash2, ArrowUp, ArrowDown } from 'lucide-react'
import { useStore } from '../store'
import { formatShort, formatUs, parseTimeToUs } from '@timeline/time'
import { type Segment } from '@shared-types/types'
import {
  buildSegmentFromMarks,
  splitSegmentAt,
  duplicateSegment,
  mergeWithNext,
  moveSegment
} from '@timeline/segments'
import { invertSilences, scenesToRanges } from '@timeline/analysis'
import { api } from '../api'
import type { PlayerHandle } from './Player'

interface Props {
  player: React.RefObject<PlayerHandle | null>
  onExport: () => void
  /** chamado antes de cada mutação dos segmentos (snapshot para undo) */
  onMutate?: () => void
}

let segCounter = 0

export default function ClipsPanel({ player, onExport, onMutate }: Props) {
  const {
    currentMediaId,
    currentProject,
    segments,
    setSegments,
    persistSegments,
    selectedSegmentId,
    setSelectedSegment,
    markInUs,
    markOutUs,
    setMarks,
    playheadUs
  } = useStore()
  const mediaSegments = segments.filter((s) => s.mediaId === currentMediaId)
  const [suggesting, setSuggesting] = useState<string | null>(null)

  const suggest = async (kind: 'speech' | 'scenes') => {
    if (!currentMediaId) return
    const current = useStore.getState().media.find((m) => m.id === currentMediaId)
    if (!current) return
    setSuggesting(kind)
    try {
      const minUs = 1_000_000 // mínimo 1s por sugestão
      let ranges: { startUs: number; endUs: number }[] = []
      if (kind === 'speech') {
        const silences = await api.detectSilences(currentMediaId)
        ranges = invertSilences(silences, current.durationUs, minUs)
      } else {
        const scenes = await api.detectScenes(currentMediaId)
        ranges = scenesToRanges(scenes, current.durationUs, minUs)
      }
      if (ranges.length === 0) return
      onMutate?.()
      const base = mediaSegments.length
      const news = ranges.map((r, i) =>
        buildSegmentFromMarks(
          currentMediaId,
          currentProject?.id ?? '',
          r.startUs as Segment['startUs'],
          r.endUs as Segment['endUs'],
          `${kind === 'speech' ? 'Fala' : 'Cena'} ${base + i + 1}`,
          base + i
        )
      )
      setSegments([...segments, ...news])
      void persistSegments()
    } finally {
      setSuggesting(null)
    }
  }

  const addFromMarks = () => {
    if (!currentMediaId || markInUs === null || markOutUs === null || markOutUs <= markInUs) return
    onMutate?.()
    segCounter++
    const seg = buildSegmentFromMarks(
      currentMediaId,
      currentProject?.id ?? '',
      markInUs,
      markOutUs,
      `Clipe ${segCounter}`,
      mediaSegments.length
    )
    setSegments([...segments, seg])
    setSelectedSegment(seg.id)
    setMarks(null, null)
    void persistSegments()
  }

  const update = (id: string, patch: Partial<Segment>) => {
    onMutate?.()
    setSegments(segments.map((s) => (s.id === id ? { ...s, ...patch } : s)))
    void persistSegments()
  }

  const remove = (id: string) => {
    onMutate?.()
    setSegments(segments.filter((s) => s.id !== id))
    if (selectedSegmentId === id) setSelectedSegment(null)
    void persistSegments()
  }

  const apply = (next: Segment[] | null) => {
    if (!next) return
    onMutate?.()
    setSegments(next)
    void persistSegments()
  }

  const duplicate = (s: Segment) => apply(duplicateSegment(segments, s.id))
  const splitAt = (s: Segment, atUs: number) => apply(splitSegmentAt(segments, s.id, atUs as Segment['startUs']))
  const merge = (s: Segment) => apply(mergeWithNext(segments, mediaSegments, s.id))
  const move = (s: Segment, dir: -1 | 1) => apply(moveSegment(segments, mediaSegments, s.id, dir))

  return (
    <div className="h-full flex flex-col bg-surface-850 border-l border-surface-700">
      <div className="px-3 py-2 border-b border-surface-700 flex items-center justify-between">
        <span className="text-sm font-medium">Clipes ({mediaSegments.length})</span>
        <button
          onClick={addFromMarks}
          disabled={markInUs === null || markOutUs === null || markOutUs <= markInUs}
          className="flex items-center gap-1 px-2 py-1 bg-accent hover:bg-accent-hover disabled:opacity-40 rounded text-[11px] text-white"
          title="Criar clipe dos marcadores In/Out"
        >
          <Plus className="w-3 h-3" /> Clipe
        </button>
      </div>
      <div className="px-3 py-1.5 border-b border-surface-700 flex gap-1.5">
        <button
          onClick={() => void suggest('speech')}
          disabled={!currentMediaId || suggesting !== null}
          className="flex-1 px-2 py-1 bg-surface-700 hover:bg-surface-600 disabled:opacity-40 rounded text-[10px]"
          title="Cria clipes nos trechos com som (detecta silêncios)"
        >
          {suggesting === 'speech' ? 'Analisando…' : 'Sugerir: falas'}
        </button>
        <button
          onClick={() => void suggest('scenes')}
          disabled={!currentMediaId || suggesting !== null}
          className="flex-1 px-2 py-1 bg-surface-700 hover:bg-surface-600 disabled:opacity-40 rounded text-[10px]"
          title="Cria clipes entre mudanças de cena"
        >
          {suggesting === 'scenes' ? 'Analisando…' : 'Sugerir: cenas'}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {mediaSegments.length === 0 ? (
          <div className="p-4 text-xs text-zinc-500 leading-relaxed">
            <p className="mb-2">Como criar clipes:</p>
            <ol className="list-decimal list-inside space-y-1">
              <li>Posicione o playhead e pressione <kbd className="bg-surface-700 px-1 rounded">I</kbd> (início)</li>
              <li>Avance e pressione <kbd className="bg-surface-700 px-1 rounded">O</kbd> (fim)</li>
              <li>Clique em <b>+ Clipe</b></li>
            </ol>
          </div>
        ) : (
          mediaSegments.map((s) => (
            <div
              key={s.id}
              onClick={() => {
                setSelectedSegment(s.id)
                player.current?.seekUs(s.startUs)
              }}
              className={`px-3 py-2 border-b border-surface-700/50 cursor-pointer ${
                selectedSegmentId === s.id ? 'bg-accent/10 border-l-2 border-l-accent' : 'hover:bg-surface-800'
              }`}
            >
              <div className="flex items-center gap-1">
                <input
                  value={s.name}
                  onFocus={() => onMutate?.()}
                  onChange={(e) => {
                    // digitação contínua: snapshot já feito no focus
                    setSegments(segments.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)))
                  }}
                  onBlur={() => void persistSegments()}
                  onClick={(e) => e.stopPropagation()}
                  className="flex-1 bg-transparent text-xs font-medium focus:outline-none border-b border-transparent focus:border-accent min-w-0"
                />
                <span className="text-[10px] text-zinc-500 font-mono">{formatShort(s.endUs - s.startUs)}</span>
              </div>
              <div className="flex items-center gap-1 mt-1.5">
                <TimeInput value={s.startUs} onCommit={(us) => update(s.id, { startUs: Math.min(us, s.endUs - 50_000) })} />
                <span className="text-zinc-600 text-[10px]">→</span>
                <TimeInput value={s.endUs} onCommit={(us) => update(s.id, { endUs: Math.max(us, s.startUs + 50_000) })} />
              </div>
              <div className="flex items-center gap-0.5 mt-1.5" onClick={(e) => e.stopPropagation()}>
                <IconBtn title="Reproduzir" onClick={() => player.current?.seekUs(s.startUs)}>
                  <Play className="w-3 h-3" />
                </IconBtn>
                <IconBtn title="Dividir no playhead (S)" onClick={() => splitAt(s, playheadUs)}>
                  <Scissors className="w-3 h-3" />
                </IconBtn>
                <IconBtn title="Unir com o próximo" onClick={() => merge(s)}>
                  <Merge className="w-3 h-3" />
                </IconBtn>
                <IconBtn title="Duplicar" onClick={() => duplicate(s)}>
                  <Copy className="w-3 h-3" />
                </IconBtn>
                <IconBtn title="Subir" onClick={() => move(s, -1)}>
                  <ArrowUp className="w-3 h-3" />
                </IconBtn>
                <IconBtn title="Descer" onClick={() => move(s, 1)}>
                  <ArrowDown className="w-3 h-3" />
                </IconBtn>
                <div className="flex-1" />
                <IconBtn title="Excluir" onClick={() => remove(s.id)} danger>
                  <Trash2 className="w-3 h-3" />
                </IconBtn>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-3 border-t border-surface-700">
        <button
          onClick={onExport}
          disabled={mediaSegments.length === 0}
          className="w-full py-2 bg-accent hover:bg-accent-hover disabled:opacity-40 rounded text-sm font-medium text-white"
        >
          Exportar {mediaSegments.length > 0 ? `${mediaSegments.length} clipe(s)` : 'clipes'}
        </button>
      </div>
    </div>
  )
}

function TimeInput({ value, onCommit }: { value: number; onCommit: (us: number) => void }) {
  const [text, setText] = useState(formatUs(value))
  const [focused, setFocused] = useState(false)
  return (
    <input
      className="time-input"
      value={focused ? text : formatUs(value)}
      onFocus={() => {
        setFocused(true)
        setText(formatUs(value))
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        setFocused(false)
        const us = parseTimeToUs(text)
        if (us !== null) onCommit(us)
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      onClick={(e) => e.stopPropagation()}
    />
  )
}

function IconBtn({
  children,
  title,
  onClick,
  danger
}: {
  children: React.ReactNode
  title: string
  onClick: () => void
  danger?: boolean
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={`p-1 rounded hover:bg-surface-700 ${danger ? 'text-rose-400 hover:bg-rose-950/50' : 'text-zinc-400'}`}
    >
      {children}
    </button>
  )
}
