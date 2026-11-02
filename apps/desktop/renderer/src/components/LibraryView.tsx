import { useState, useCallback } from 'react'
import { FilePlus, FolderOpen, Film, AlertTriangle } from 'lucide-react'
import { useStore } from '../store'
import { api } from '../api'
import { formatShort } from '@timeline/time'
import type { ImportedMedia } from '@shared-types/types'

export default function LibraryView() {
  const { media, refreshMedia, currentProject, openProject, createProject, selectMedia, setView } =
    useStore()
  const [dragOver, setDragOver] = useState(false)
  const [includeSubdirs, setIncludeSubdirs] = useState(false)
  const [skipped, setSkipped] = useState<{ path: string; reason: string }[]>([])

  const doImport = useCallback(
    async (paths: string[]) => {
      const res = await api.importPaths(paths, currentProject?.id ?? null)
      setSkipped(res.skipped)
      await refreshMedia()
    },
    [currentProject, refreshMedia]
  )

  const openInEditor = async (m: ImportedMedia) => {
    if (!currentProject) {
      await createProject(m.fileName.replace(/\.[^.]+$/, ''))
    }
    await selectMedia(m.id)
    setView('editor')
  }

  return (
    <div className="flex-1 overflow-auto p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold">Biblioteca</h1>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-zinc-500">
            <input
              type="checkbox"
              checked={includeSubdirs}
              onChange={(e) => setIncludeSubdirs(e.target.checked)}
              className="accent-accent"
            />
            incluir subpastas
          </label>
          <button
            onClick={async () => {
              const res = await api.importPickDirectory(currentProject?.id ?? null, includeSubdirs)
              setSkipped(res.skipped)
              await refreshMedia()
            }}
            className="flex items-center gap-2 px-3 py-1.5 bg-surface-800 hover:bg-surface-700 rounded border border-surface-600 text-xs"
          >
            <FolderOpen className="w-3.5 h-3.5" /> Pasta
          </button>
          <button
            onClick={async () => {
              const res = await api.importPickFiles(currentProject?.id ?? null)
              setSkipped(res.skipped)
              await refreshMedia()
            }}
            className="flex items-center gap-2 px-3 py-1.5 bg-accent hover:bg-accent-hover rounded text-xs font-medium text-white"
          >
            <FilePlus className="w-3.5 h-3.5" /> Importar vídeos
          </button>
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          const paths = Array.from(e.dataTransfer.files).map((f) => (f as File & { path?: string }).path ?? '')
          void doImport(paths.filter(Boolean))
        }}
        className={`rounded-xl border-2 border-dashed transition-colors ${
          dragOver ? 'border-accent bg-accent/5' : 'border-surface-600'
        }`}
      >
        {media.length === 0 ? (
          <div className="py-20 text-center text-zinc-500">
            <Film className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p className="text-sm">Arraste vídeos aqui ou use Importar</p>
            <p className="text-xs mt-1">MP4, MOV, MKV, AVI, WEBM, M4V, MPEG, TS — até 100 por lote</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 p-3">
            {media.map((m) => (
              <button
                key={m.id}
                onClick={() => void openInEditor(m)}
                className="bg-surface-800 hover:bg-surface-700 rounded-lg border border-surface-700 p-3 text-left"
              >
                <div className="flex items-start gap-2">
                  <Film className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm truncate">{m.fileName}</div>
                    <div className="text-[11px] text-zinc-500 mt-1 space-x-2">
                      <span>{formatShort(m.durationUs)}</span>
                      <span>
                        {m.width}×{m.height}
                      </span>
                      <span>{m.videoCodec}</span>
                      <span>{m.fpsAvg ? `${m.fpsAvg.toFixed(0)}fps` : ''}</span>
                      {m.hasAudio ? <span>🔊</span> : <span>sem áudio</span>}
                    </div>
                    {m.missing && (
                      <div className="text-[11px] text-amber-400 mt-1 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> arquivo movido/ausente
                      </div>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {skipped.length > 0 && (
        <div className="mt-4 bg-amber-950/30 border border-amber-900/50 rounded-lg p-3">
          <div className="text-xs font-medium text-amber-300 mb-1">
            {skipped.length} arquivo(s) ignorado(s):
          </div>
          {skipped.map((s) => (
            <div key={s.path} className="text-[11px] text-amber-200/70">
              {s.path.split('/').pop()} — {s.reason}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
