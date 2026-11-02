import { useEffect } from 'react'
import { useStore } from './store'
import { api } from './api'
import Sidebar from './components/Sidebar'
import HomeView from './components/HomeView'
import ProjectsView from './components/ProjectsView'
import LibraryView from './components/LibraryView'
import EditorView from './components/EditorView'
import QueueView from './components/QueueView'
import HistoryView from './components/HistoryView'
import SettingsView from './components/SettingsView'

export default function App() {
  const { ready, view, init, refreshJobs } = useStore()

  useEffect(() => {
    void init()
    const off = api.onJobEvent(() => void refreshJobs())
    return off
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!ready) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-surface-900">
        <div className="text-zinc-500 text-sm">Iniciando ClipForge…</div>
      </div>
    )
  }

  return (
    <div className="h-screen w-screen flex bg-surface-900">
      <Sidebar />
      <main className="flex-1 min-w-0 flex flex-col">
        {view === 'home' && <HomeView />}
        {view === 'projects' && <ProjectsView />}
        {view === 'library' && <LibraryView />}
        {view === 'editor' && <EditorView />}
        {view === 'queue' && <QueueView />}
        {view === 'history' && <HistoryView />}
        {view === 'settings' && <SettingsView />}
      </main>
    </div>
  )
}
