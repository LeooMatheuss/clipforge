import { useEffect, useRef, useState } from 'react'
import { FolderOpen, Cpu, MemoryStick, Zap } from 'lucide-react'
import { useStore } from '../store'
import { api } from '../api'
import { DEFAULT_SHORTCUTS, type AppSettings, type HardwareInfo } from '@shared-types/types'

export default function SettingsView() {
  const { settings, refreshSettings } = useStore()
  const [hw, setHw] = useState<HardwareInfo | null>(null)
  const [draft, setDraft] = useState<AppSettings | null>(null)
  const [saved, setSaved] = useState(false)
  const [capturing, setCapturing] = useState<string | null>(null)
  const captureRef = useRef<string | null>(null)
  captureRef.current = capturing

  // captura a próxima tecla pressionada para rebind
  useEffect(() => {
    if (!capturing) return
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const action = captureRef.current
      if (!action) return
      if (e.code === 'Escape') {
        setCapturing(null)
        return
      }
      const mods = `${e.ctrlKey || e.metaKey ? 'Ctrl+' : ''}${e.shiftKey ? 'Shift+' : ''}${e.altKey ? 'Alt+' : ''}`
      if (['ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'].includes(e.code)) return
      const code = `${mods}${e.code}`
      setDraft((d) => (d ? { ...d, shortcuts: { ...d.shortcuts, [action]: code } } : d))
      setCapturing(null)
      setSaved(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [capturing])

  useEffect(() => {
    void api.getHardware().then(setHw)
  }, [])
  useEffect(() => {
    if (settings && !draft) setDraft(settings)
  }, [settings, draft])

  if (!draft) return <div className="p-6 text-zinc-500 text-sm">Carregando…</div>

  const patch = (p: Partial<AppSettings>) => {
    setDraft((d) => (d ? { ...d, ...p } : d))
    setSaved(false)
  }

  const save = async () => {
    await api.saveSettings(draft)
    await refreshSettings()
    setSaved(true)
  }

  return (
    <div className="flex-1 overflow-auto p-6 max-w-2xl">
      <h1 className="text-lg font-semibold mb-4">Configurações</h1>

      {/* Hardware */}
      {hw && (
        <section className="bg-surface-800 border border-surface-700 rounded-lg p-4 mb-4">
          <h2 className="text-xs font-semibold text-zinc-400 mb-3 flex items-center gap-2">
            <Cpu className="w-3.5 h-3.5" /> Hardware detectado
          </h2>
          <div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-400">
            <div>CPU: {hw.cpuModel}</div>
            <div>Núcleos: {hw.cpuCores}</div>
            <div className="flex items-center gap-1">
              <MemoryStick className="w-3 h-3" /> RAM: {(hw.totalMemMb / 1024).toFixed(1)} GB (livre {(hw.freeMemMb / 1024).toFixed(1)} GB)
            </div>
            <div className="flex items-center gap-1">
              <Zap className="w-3 h-3" /> HW encode: {hw.hwEncoders.length ? hw.hwEncoders.join(', ') : 'nenhum (CPU)'}
            </div>
            <div className="col-span-2 text-zinc-600 truncate">{hw.ffmpegVersion}</div>
          </div>
        </section>
      )}

      <section className="bg-surface-800 border border-surface-700 rounded-lg p-4 mb-4 space-y-4">
        <h2 className="text-xs font-semibold text-zinc-400">Geral</h2>
        <Row label="Idioma">
          <select className="inp w-48" value={draft.language} onChange={(e) => patch({ language: e.target.value as AppSettings['language'] })}>
            <option value="pt-BR">Português (BR)</option>
            <option value="en">English</option>
          </select>
        </Row>
        <Row label="Diretório padrão de exportação">
          <div className="flex gap-2 w-96">
            <input className="inp" value={draft.defaultExportDir} onChange={(e) => patch({ defaultExportDir: e.target.value })} />
            <button
              className="px-2 bg-surface-700 hover:bg-surface-600 rounded"
              onClick={async () => {
                const dir = await api.pickDirectory('Diretório padrão de exportação')
                if (dir) patch({ defaultExportDir: dir })
              }}
            >
              <FolderOpen className="w-4 h-4" />
            </button>
          </div>
        </Row>
      </section>

      <section className="bg-surface-800 border border-surface-700 rounded-lg p-4 mb-4 space-y-4">
        <h2 className="text-xs font-semibold text-zinc-400">Processamento</h2>
        <Row label="Exportações simultâneas">
          <div className="flex items-center gap-3">
            <input
              type="range" min={1} max={8} value={draft.concurrency}
              onChange={(e) => patch({ concurrency: Number(e.target.value) })}
              className="w-48 accent-accent"
            />
            <span className="text-xs w-6">{draft.concurrency}</span>
          </div>
        </Row>
        <Row label="Intervalo de thumbnails (s)">
          <input
            type="number" min={1} max={60} className="inp w-24" value={draft.thumbnailIntervalSec}
            onChange={(e) => patch({ thumbnailIntervalSec: Number(e.target.value) })}
          />
        </Row>
        <Row label="Limite de cache (MB)">
          <input
            type="number" min={128} max={32768} className="inp w-24" value={draft.cacheMaxMb}
            onChange={(e) => patch({ cacheMaxMb: Number(e.target.value) })}
          />
        </Row>
        <Row label="Snap aos keyframes">
          <input type="checkbox" checked={draft.snapToKeyframes} onChange={(e) => patch({ snapToKeyframes: e.target.checked })} className="accent-accent" />
        </Row>
      </section>

      <section className="bg-surface-800 border border-surface-700 rounded-lg p-4 mb-4">
        <h2 className="text-xs font-semibold text-zinc-400 mb-3">Atalhos de teclado</h2>
        <p className="text-[10px] text-zinc-600 mb-2">Clique numa tecla para redefinir (Esc cancela).</p>
        <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-[11px] text-zinc-400">
          {Object.entries(draft.shortcuts).map(([action, key]) => (
            <div key={action} className="flex justify-between py-0.5">
              <span>{SHORTCUT_LABELS[action] ?? action}</span>
              <button
                onClick={() => setCapturing(action)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                  capturing === action ? 'bg-accent text-white animate-pulse' : 'bg-surface-700 hover:bg-surface-600'
                }`}
              >
                {capturing === action ? 'pressione…' : key}
              </button>
            </div>
          ))}
        </div>
        <button
          className="mt-3 text-[10px] text-zinc-500 hover:text-zinc-300 underline"
          onClick={() => {
            setDraft((d) => (d ? { ...d, shortcuts: { ...DEFAULT_SHORTCUTS } } : d))
            setSaved(false)
          }}
        >
          Restaurar padrões
        </button>
      </section>

      <section className="bg-surface-800 border border-surface-700 rounded-lg p-4 mb-6">
        <h2 className="text-xs font-semibold text-zinc-400 mb-2">Privacidade</h2>
        <p className="text-[11px] text-zinc-500">
          Processamento 100% local. Nenhum vídeo, metadado ou transcrição é enviado a servidores externos.
          Telemetria desativada permanentemente.
        </p>
      </section>

      <button
        onClick={() => void save()}
        className="px-5 py-2 bg-accent hover:bg-accent-hover rounded text-sm font-medium text-white"
      >
        {saved ? 'Salvo ✓' : 'Salvar configurações'}
      </button>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-xs text-zinc-400">{label}</span>
      {children}
    </div>
  )
}

const SHORTCUT_LABELS: Record<string, string> = {
  playPause: 'Reproduzir / Pausar',
  markIn: 'Marcar início',
  markOut: 'Marcar fim',
  splitSegment: 'Dividir clipe',
  deleteSegment: 'Excluir clipe',
  undo: 'Desfazer',
  redo: 'Refazer',
  prevFrame: 'Frame anterior',
  nextFrame: 'Próximo frame',
  seekBack: 'Voltar 5s',
  seekForward: 'Avançar 5s',
  saveProject: 'Salvar projeto'
}
