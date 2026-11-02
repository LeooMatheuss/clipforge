import { useMemo, useState } from 'react'
import {
  Play,
  Pause,
  XCircle,
  RotateCcw,
  Trash2,
  FolderOpen,
  Ban,
  Eraser,
  Copy,
  Check
} from 'lucide-react'
import { useStore } from '../store'
import { api } from '../api'
import { formatShort } from '@timeline/time'
import type { ExportJob } from '@shared-types/types'

const STATUS_LABEL: Record<string, string> = {
  pending: 'na fila',
  preparing: 'preparando',
  processing: 'processando',
  paused: 'pausado',
  completed: 'concluído',
  failed: 'falhou',
  cancelled: 'cancelado',
  interrupted: 'interrompido'
}

const STATUS_COLOR: Record<string, string> = {
  pending: 'text-zinc-400',
  preparing: 'text-sky-400',
  processing: 'text-accent',
  paused: 'text-amber-400',
  completed: 'text-emerald-400',
  failed: 'text-rose-400',
  cancelled: 'text-zinc-500',
  interrupted: 'text-amber-400'
}

export default function QueueView() {
  const { jobs, refreshJobs } = useStore()

  const active = jobs.filter((j) =>
    ['pending', 'preparing', 'processing', 'paused', 'interrupted'].includes(j.status)
  )
  const done = jobs.filter((j) => ['completed', 'failed', 'cancelled'].includes(j.status))
  const overall = useMemo(() => {
    const processing = jobs.filter((j) => j.status === 'processing')
    const completed = jobs.filter((j) => j.status === 'completed').length
    const total = jobs.length
    return { processing: processing.length, completed, total }
  }, [jobs])

  return (
    <div className="flex-1 overflow-auto p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold">Processamento</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={async () => {
              await api.startQueue()
              await refreshJobs()
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-accent hover:bg-accent-hover rounded text-xs font-medium text-white"
          >
            <Play className="w-3.5 h-3.5" /> Iniciar fila
          </button>
          <button
            onClick={async () => {
              await api.pauseQueue()
              await refreshJobs()
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-700 hover:bg-surface-600 rounded text-xs"
          >
            <Pause className="w-3.5 h-3.5" /> Pausar
          </button>
          <button
            onClick={async () => {
              await api.resumeQueue()
              await refreshJobs()
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-700 hover:bg-surface-600 rounded text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Retomar
          </button>
          <button
            onClick={async () => {
              if (confirm('Cancelar toda a fila?')) {
                await api.cancelAll()
                await refreshJobs()
              }
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-900/60 hover:bg-rose-900 rounded text-xs text-rose-200"
          >
            <Ban className="w-3.5 h-3.5" /> Cancelar tudo
          </button>
          <button
            onClick={async () => {
              await api.clearFinished()
              await refreshJobs()
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-700 hover:bg-surface-600 rounded text-xs"
            title="Limpar concluídos/falhos"
          >
            <Eraser className="w-3.5 h-3.5" /> Limpar
          </button>
        </div>
      </div>

      <div className="text-xs text-zinc-500 mb-3">
        {overall.completed}/{overall.total} concluídos · {overall.processing} processando
      </div>

      {active.length === 0 && done.length === 0 && (
        <div className="text-center text-zinc-600 py-16 text-sm">
          Nenhuma tarefa na fila. Crie clipes no editor e clique em Exportar.
        </div>
      )}

      {/* ordem estável: jobs ordenados por created_at/rowid no backend; linhas não
          se movem ao mudar de status para evitar clique no botão errado */}
      <div className="space-y-2">
        {jobs.map((j) => (
          <JobRow key={j.id} job={j} onChanged={refreshJobs} />
        ))}
      </div>
    </div>
  )
}

function JobRow({ job, onChanged }: { job: ExportJob; onChanged: () => Promise<void> }) {
  const pct = Math.round(job.progress * 100)
  const running = job.status === 'processing'
  const [copied, setCopied] = useState(false)

  // ETA estimado a partir do tempo decorrido e progresso real
  const eta = useMemo(() => {
    if (!running || !job.startedAt || job.progress <= 0.02) return null
    const elapsed = Date.now() - job.startedAt
    const remaining = Math.round((elapsed * (1 - job.progress)) / job.progress / 1000)
    return remaining > 0 && remaining < 36000 ? remaining : null
  }, [running, job.startedAt, job.progress])
  return (
    <div className="bg-surface-800 border border-surface-700 rounded-lg p-3">
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm truncate">{job.clipName}</span>
            <span className={`text-[10px] ${STATUS_COLOR[job.status]}`}>{STATUS_LABEL[job.status]}</span>
            {running && job.speedX && (
              <span className="text-[10px] text-zinc-500">{job.speedX.toFixed(1)}x</span>
            )}
            {running && eta !== null && (
              <span className="text-[10px] text-zinc-500">~{eta}s restantes</span>
            )}
          </div>
          <div className="text-[10px] text-zinc-500 mt-0.5 font-mono truncate">
            {formatShort(job.startUs)}–{formatShort(job.endUs)} · {job.outputPath}
          </div>
        </div>
        <div className="w-40">
          <div className="h-1.5 bg-surface-700 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                job.status === 'failed' ? 'bg-rose-500' : job.status === 'completed' ? 'bg-emerald-500' : 'bg-accent'
              }`}
              style={{ width: `${job.status === 'completed' ? 100 : pct}%` }}
            />
          </div>
          <div className="text-[10px] text-zinc-500 mt-0.5 text-right">{pct}%</div>
        </div>
        <div className="flex items-center gap-1">
          {job.status === 'completed' && (
            <button
              className="p-1.5 hover:bg-surface-700 rounded text-zinc-400"
              title="Abrir pasta"
              onClick={() => void api.showInFolder(job.outputPath)}
            >
              <FolderOpen className="w-4 h-4" />
            </button>
          )}
          {(job.status === 'failed' || job.status === 'interrupted' || job.status === 'cancelled') && (
            <button
              className="p-1.5 hover:bg-surface-700 rounded text-zinc-400"
              title="Reprocessar"
              onClick={async () => {
                await api.retryJob(job.id)
                await onChanged()
              }}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          {['pending', 'processing', 'preparing', 'paused', 'interrupted'].includes(job.status) && (
            <button
              className="p-1.5 hover:bg-surface-700 rounded text-rose-400"
              title="Cancelar"
              onClick={async () => {
                await api.cancelJob(job.id)
                await onChanged()
              }}
            >
              <XCircle className="w-4 h-4" />
            </button>
          )}
          {['completed', 'failed', 'cancelled'].includes(job.status) && (
            <button
              className="p-1.5 hover:bg-surface-700 rounded text-zinc-500"
              title="Remover do histórico"
              onClick={async () => {
                if (!confirm(`Remover "${job.clipName}" do histórico?`)) return
                await api.removeJob(job.id)
                await onChanged()
              }}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
      {job.error && (
        <div className="mt-2 flex items-start gap-2 text-[10px] text-rose-300/80 bg-rose-950/40 rounded p-2 font-mono">
          <span className="flex-1 break-all">{job.error}</span>
          <button
            className="shrink-0 p-1 hover:bg-rose-900/60 rounded"
            title="Copiar detalhes do erro"
            onClick={() => {
              void navigator.clipboard.writeText(`[ClipForge] job ${job.id} falhou:\n${job.error}\noutput: ${job.outputPath}`)
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>
      )}
    </div>
  )
}
