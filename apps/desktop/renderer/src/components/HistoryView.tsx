import { FolderOpen } from 'lucide-react'
import { useStore } from '../store'
import { api } from '../api'
import { formatShort } from '@timeline/time'

export default function HistoryView() {
  const jobs = useStore((s) => s.jobs)
  const finished = jobs.filter((j) => ['completed', 'failed', 'cancelled'].includes(j.status))

  return (
    <div className="flex-1 overflow-auto p-6">
      <h1 className="text-lg font-semibold mb-4">Histórico</h1>
      {finished.length === 0 ? (
        <div className="text-center text-zinc-600 py-16 text-sm">Nenhuma exportação finalizada ainda.</div>
      ) : (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-zinc-500 border-b border-surface-700">
              <th className="pb-2 font-medium">Clipe</th>
              <th className="pb-2 font-medium">Status</th>
              <th className="pb-2 font-medium">Intervalo</th>
              <th className="pb-2 font-medium">Saída</th>
              <th className="pb-2 font-medium">Concluído</th>
              <th className="pb-2" />
            </tr>
          </thead>
          <tbody>
            {finished.map((j) => (
              <tr key={j.id} className="border-b border-surface-700/50 hover:bg-surface-800">
                <td className="py-2 pr-4">{j.clipName}</td>
                <td className={`py-2 pr-4 ${j.status === 'completed' ? 'text-emerald-400' : j.status === 'failed' ? 'text-rose-400' : 'text-zinc-500'}`}>
                  {j.status === 'completed' ? 'concluído' : j.status === 'failed' ? 'falhou' : 'cancelado'}
                </td>
                <td className="py-2 pr-4 font-mono">
                  {formatShort(j.startUs)}–{formatShort(j.endUs)}
                </td>
                <td className="py-2 pr-4 text-zinc-500 truncate max-w-64">{j.outputPath}</td>
                <td className="py-2 pr-4 text-zinc-500">
                  {j.finishedAt ? new Date(j.finishedAt).toLocaleString('pt-BR') : '—'}
                </td>
                <td className="py-2">
                  {j.status === 'completed' && (
                    <button
                      className="p-1 hover:bg-surface-700 rounded text-zinc-400"
                      onClick={() => void api.showInFolder(j.outputPath)}
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
