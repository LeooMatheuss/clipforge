import { create } from 'zustand'
import { api } from './api'
import type {
  AppSettings,
  ExportJob,
  ImportedMedia,
  Project,
  Segment,
  ThumbnailStrip,
  WaveformData
} from '@shared-types/types'

export type View = 'home' | 'editor' | 'projects' | 'library' | 'queue' | 'history' | 'settings'

interface AppState {
  ready: boolean
  view: View
  projects: Project[]
  currentProject: Project | null
  media: ImportedMedia[]
  currentMediaId: string | null
  mediaUrl: string | null
  mediaTranscoded: boolean
  segments: Segment[]
  jobs: ExportJob[]
  settings: AppSettings | null
  thumbnails: ThumbnailStrip | null
  waveform: WaveformData | null
  /** posição atual do player em µs (sync com timeline) */
  playheadUs: number
  selectedSegmentId: string | null
  markInUs: number | null
  markOutUs: number | null

  init: () => Promise<void>
  setView: (v: View) => void
  refreshProjects: () => Promise<void>
  openProject: (p: Project | null) => Promise<void>
  createProject: (name: string) => Promise<void>
  refreshMedia: () => Promise<void>
  selectMedia: (id: string | null) => Promise<void>
  refreshSegments: () => Promise<void>
  setSegments: (segs: Segment[]) => void
  persistSegments: () => Promise<void>
  refreshJobs: () => Promise<void>
  setPlayhead: (us: number) => void
  setSelectedSegment: (id: string | null) => void
  setMarks: (inUs: number | null, outUs: number | null) => void
  refreshSettings: () => Promise<void>
}

export const useStore = create<AppState>((set, get) => ({
  ready: false,
  view: 'home',
  projects: [],
  currentProject: null,
  media: [],
  currentMediaId: null,
  mediaUrl: null,
  mediaTranscoded: false,
  segments: [],
  jobs: [],
  settings: null,
  thumbnails: null,
  waveform: null,
  playheadUs: 0,
  selectedSegmentId: null,
  markInUs: null,
  markOutUs: null,

  init: async () => {
    await Promise.all([get().refreshSettings(), get().refreshProjects(), get().refreshJobs(), get().refreshMedia()])
    set({ ready: true })
  },

  setView: (view) => set({ view }),

  refreshProjects: async () => {
    set({ projects: await api.listProjects() })
  },

  openProject: async (p) => {
    set({ currentProject: p, currentMediaId: null, mediaUrl: null, segments: [], view: 'editor' })
    await Promise.all([get().refreshMedia(), get().refreshSegments()])
  },

  createProject: async (name) => {
    const p = await api.createProject(name)
    await get().refreshProjects()
    await get().openProject(p)
  },

  refreshMedia: async () => {
    const projectId = get().currentProject?.id ?? null
    set({ media: await api.getProjectMedia(projectId) })
  },

  selectMedia: async (id) => {
    set({ currentMediaId: id, mediaUrl: null, thumbnails: null, waveform: null, markInUs: null, markOutUs: null })
    if (!id) return
    const [urlInfo] = await Promise.all([
      api.getMediaUrl(id),
      api.getThumbnails(id).then((t) => set({ thumbnails: t })),
      api.getWaveform(id).then((w) => set({ waveform: w }))
    ])
    set({ mediaUrl: urlInfo?.url ?? null, mediaTranscoded: urlInfo?.transcoded ?? false })
  },

  refreshSegments: async () => {
    const pid = get().currentProject?.id
    set({ segments: pid ? await api.listSegments(pid) : [] })
  },

  setSegments: (segments) => set({ segments }),

  persistSegments: async () => {
    const pid = get().currentProject?.id
    if (pid) await api.saveSegments(pid, get().segments)
  },

  refreshJobs: async () => {
    set({ jobs: await api.listJobs() })
  },

  setPlayhead: (us) => set({ playheadUs: us }),
  setSelectedSegment: (id) => set({ selectedSegmentId: id }),
  setMarks: (markInUs, markOutUs) => set({ markInUs, markOutUs }),

  refreshSettings: async () => {
    set({ settings: await api.getSettings() })
  }
}))
