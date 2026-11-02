import { useState } from 'react'
import { FolderPlus, Pencil, Trash2 } from 'lucide-react'
import { useStore } from '../store'
import { api } from '../api'

export default function ProjectsView() {
  const { projects, openProject, refreshProjects } = useStore()
  const [name, setName] = useState('')
  const createProject = useStore((s) => s.createProject)

  return (
    <div className="flex-1 overflow-auto p-6 max-w-3xl">
      <h1 className="text-lg font-semibold mb-4">Projetos</h1>

      <div className="flex gap-2 mb-6">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome do novo projeto"
          className="flex-1 bg-surface-800 border border-surface-600 rounded px-3 py-2 text-sm focus:outline-none focus:border-accent"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && name.trim()) {
              void createProject(name.trim())
              setName('')
            }
          }}
        />
        <button
          onClick={() => {
            if (name.trim()) {
              void createProject(name.trim())
              setName('')
            }
          }}
          className="flex items-center gap-2 px-4 py-2 bg-accent hover:bg-accent-hover rounded text-sm font-medium text-white"
        >
          <FolderPlus className="w-4 h-4" /> Criar
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="text-center text-zinc-600 py-16 text-sm">
          Nenhum projeto. Crie um para organizar vídeos e clipes.
        </div>
      ) : (
        <div className="space-y-2">
          {projects.map((p) => (
            <div
              key={p.id}
              className="flex items-center gap-3 bg-surface-800 hover:bg-surface-700 border border-surface-700 rounded-lg px-4 py-3 cursor-pointer"
              onClick={() => void openProject(p)}
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{p.name}</div>
                <div className="text-[10px] text-zinc-500">
                  Atualizado {new Date(p.updatedAt).toLocaleString('pt-BR')}
                </div>
              </div>
              <button
                className="p-1.5 hover:bg-surface-600 rounded text-zinc-400"
                title="Renomear"
                onClick={async (e) => {
                  e.stopPropagation()
                  const novo = prompt('Novo nome:', p.name)
                  if (novo?.trim()) {
                    await api.renameProject(p.id, novo.trim())
                    await refreshProjects()
                  }
                }}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                className="p-1.5 hover:bg-rose-950/60 rounded text-rose-400"
                title="Excluir projeto"
                onClick={async (e) => {
                  e.stopPropagation()
                  if (confirm(`Excluir "${p.name}"? Os arquivos de vídeo originais não serão apagados.`)) {
                    await api.deleteProject(p.id)
                    await refreshProjects()
                  }
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
