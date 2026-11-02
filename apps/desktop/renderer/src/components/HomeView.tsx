import { useState } from 'react'
import { FolderPlus, Import, Scissors } from 'lucide-react'
import { useStore } from '../store'

export default function HomeView() {
  const { projects, jobs, media, createProject, openProject, refreshMedia } = useStore()
  const [name, setName] = useState('')

  const activeJobs = jobs.filter((j) => j.status === 'processing').length
  const doneJobs = jobs.filter((j) => j.status === 'completed').length

  return (
    <div className="flex-1 overflow-auto p-8">
      <h1 className="text-2xl font-semibold mb-1">ClipForge</h1>
      <p className="text-zinc-500 text-sm mb-8">
        Recorte, segmente e exporte vídeos em lote — rápido e 100% local.
      </p>

      <div className="grid grid-cols-3 gap-4 max-w-3xl mb-10">
        <div className="bg-surface-800 rounded-lg p-4 border border-surface-700">
          <div className="text-2xl font-semibold">{media.length}</div>
          <div className="text-xs text-zinc-500">vídeos importados</div>
        </div>
        <div className="bg-surface-800 rounded-lg p-4 border border-surface-700">
          <div className="text-2xl font-semibold">{activeJobs}</div>
          <div className="text-xs text-zinc-500">exportações ativas</div>
        </div>
        <div className="bg-surface-800 rounded-lg p-4 border border-surface-700">
          <div className="text-2xl font-semibold">{doneJobs}</div>
          <div className="text-xs text-zinc-500">clipes concluídos</div>
        </div>
      </div>

      <div className="max-w-3xl">
        <h2 className="text-sm font-medium text-zinc-400 mb-3 flex items-center gap-2">
          <FolderPlus className="w-4 h-4" /> Novo projeto
        </h2>
        <div className="flex gap-2 mb-8">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome do projeto"
            className="flex-1 bg-surface-800 border border-surface-600 rounded px-3 py-2 text-sm focus:outline-none focus:border-accent"
            onKeyDown={(e) => e.key === 'Enter' && name.trim() && void createProject(name.trim())}
          />
          <button
            onClick={() => name.trim() && void createProject(name.trim())}
            className="px-4 py-2 bg-accent hover:bg-accent-hover rounded text-sm font-medium text-white"
          >
            Criar
          </button>
        </div>

        {projects.length > 0 && (
          <>
            <h2 className="text-sm font-medium text-zinc-400 mb-3">Projetos recentes</h2>
            <div className="space-y-1">
              {projects.slice(0, 6).map((p) => (
                <button
                  key={p.id}
                  onClick={() => void openProject(p)}
                  className="w-full flex items-center gap-3 px-4 py-3 bg-surface-800 hover:bg-surface-700 rounded-lg border border-surface-700 text-left"
                >
                  <Scissors className="w-4 h-4 text-accent" />
                  <span className="flex-1 text-sm">{p.name}</span>
                  <span className="text-xs text-zinc-500">
                    {new Date(p.updatedAt).toLocaleDateString('pt-BR')}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        <div className="mt-10 flex gap-3">
          <button
            onClick={async () => {
              await useStore.getState().setView('library')
              await refreshMedia()
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-surface-800 hover:bg-surface-700 rounded-lg border border-surface-700 text-sm"
          >
            <Import className="w-4 h-4" /> Importar vídeos
          </button>
        </div>
      </div>
    </div>
  )
}
