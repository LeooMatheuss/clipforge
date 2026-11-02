import { useState } from 'react'
import {
  Clapperboard,
  FolderKanban,
  Home,
  ListVideo,
  History,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Library
} from 'lucide-react'
import { useStore, type View } from '../store'

const ITEMS: { view: View; label: string; icon: typeof Home }[] = [
  { view: 'home', label: 'Início', icon: Home },
  { view: 'projects', label: 'Projetos', icon: FolderKanban },
  { view: 'library', label: 'Biblioteca', icon: Library },
  { view: 'queue', label: 'Processamento', icon: ListVideo },
  { view: 'history', label: 'Histórico', icon: History },
  { view: 'settings', label: 'Configurações', icon: Settings }
]

export default function Sidebar() {
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const jobs = useStore((s) => s.jobs)
  const [collapsed, setCollapsed] = useState(false)

  const activeJobs = jobs.filter((j) => ['pending', 'processing', 'preparing'].includes(j.status)).length

  return (
    <aside
      className={`flex flex-col bg-surface-850 border-r border-surface-700 transition-all ${
        collapsed ? 'w-14' : 'w-48'
      }`}
    >
      <div className="flex items-center gap-2 px-3 h-14 border-b border-surface-700">
        <Clapperboard className="w-6 h-6 text-accent shrink-0" />
        {!collapsed && <span className="font-semibold text-sm tracking-wide">ClipForge</span>}
      </div>
      <nav className="flex-1 py-2">
        {ITEMS.map(({ view: v, label, icon: Icon }) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
              view === v
                ? 'bg-surface-700 text-white border-r-2 border-accent'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-surface-800'
            }`}
            title={label}
          >
            <Icon className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="flex-1 text-left">{label}</span>}
            {!collapsed && v === 'queue' && activeJobs > 0 && (
              <span className="text-[10px] bg-accent text-white rounded-full px-1.5 py-0.5">
                {activeJobs}
              </span>
            )}
          </button>
        ))}
      </nav>
      <button
        onClick={() => setCollapsed((c) => !c)}
        className="p-3 text-zinc-500 hover:text-zinc-300 border-t border-surface-700"
        title={collapsed ? 'Expandir' : 'Recolher'}
      >
        {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
      </button>
    </aside>
  )
}
