import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC, type JobEvent } from '@shared-types/ipc'
import type {
  AppSettings,
  ExportSettings,
  ImportResult,
  MediaInfo,
  Segment,
  ThumbnailStrip,
  WaveformData,
  SceneChange,
  SilenceRange,
  HardwareInfo,
  Project,
  ImportedMedia,
  ExportJob
} from '@shared-types/types'

/**
 * API interna tipada exposta ao renderer via contextBridge.
 * Nenhum comando arbitrário do SO é acessível — somente estas operações.
 */
const api = {
  // importação
  importPickFiles: (projectId: string | null): Promise<ImportResult> =>
    ipcRenderer.invoke(IPC.importPickFiles, projectId),
  importPickDirectory: (projectId: string | null, includeSubdirs: boolean): Promise<ImportResult> =>
    ipcRenderer.invoke(IPC.importPickDirectory, projectId, includeSubdirs),
  importPaths: (paths: string[], projectId: string | null): Promise<ImportResult> =>
    ipcRenderer.invoke(IPC.importPaths, paths, projectId),
  /**
   * Caminho absoluto de um File vindo de drag & drop ou <input type="file">.
   * Substitui `File.path`, removido no Electron 32. Retorna '' quando o File
   * não corresponde a um arquivo do disco.
   */
  getPathForFile: (file: File): string => {
    if (!(file instanceof File)) return ''
    try {
      return webUtils.getPathForFile(file)
    } catch {
      return ''
    }
  },
  probeFile: (p: string): Promise<MediaInfo> => ipcRenderer.invoke(IPC.probeFile, p),
  mediaExists: (p: string): Promise<boolean> => ipcRenderer.invoke(IPC.mediaExists, p),
  relocateMedia: (mediaId: string): Promise<MediaInfo | { error: string } | null> =>
    ipcRenderer.invoke(IPC.relocateMedia, mediaId),

  // preview
  getMediaUrl: (mediaId: string): Promise<{ url: string; transcoded: boolean } | null> =>
    ipcRenderer.invoke(IPC.getMediaUrl, mediaId),
  getThumbnails: (mediaId: string, intervalSec?: number): Promise<ThumbnailStrip | null> =>
    ipcRenderer.invoke(IPC.getThumbnails, mediaId, intervalSec),
  getWaveform: (mediaId: string): Promise<WaveformData | null> =>
    ipcRenderer.invoke(IPC.getWaveform, mediaId),

  // análise de conteúdo
  getKeyframes: (mediaId: string): Promise<number[]> =>
    ipcRenderer.invoke(IPC.getKeyframes, mediaId),
  detectScenes: (mediaId: string, threshold?: number): Promise<SceneChange[]> =>
    ipcRenderer.invoke(IPC.detectScenes, mediaId, threshold),
  detectSilences: (mediaId: string, noiseDb?: number, minDur?: number): Promise<SilenceRange[]> =>
    ipcRenderer.invoke(IPC.detectSilences, mediaId, noiseDb, minDur),

  // projetos
  listProjects: (): Promise<Project[]> => ipcRenderer.invoke(IPC.listProjects),
  createProject: (name: string): Promise<Project> => ipcRenderer.invoke(IPC.createProject, name),
  renameProject: (id: string, name: string): Promise<void> =>
    ipcRenderer.invoke(IPC.renameProject, id, name),
  deleteProject: (id: string): Promise<void> => ipcRenderer.invoke(IPC.deleteProject, id),
  getProjectMedia: (projectId?: string | null): Promise<ImportedMedia[]> =>
    ipcRenderer.invoke(IPC.getProjectMedia, projectId),
  listSegments: (projectId: string): Promise<Segment[]> =>
    ipcRenderer.invoke(IPC.listSegments, projectId),
  saveSegments: (projectId: string, segments: Segment[]): Promise<boolean> =>
    ipcRenderer.invoke(IPC.saveSegments, projectId, segments),

  // fila
  enqueueSegments: (
    projectId: string,
    segments: Segment[],
    settings: ExportSettings,
    outputDir: string
  ): Promise<ExportJob[]> => ipcRenderer.invoke(IPC.enqueueSegments, projectId, segments, settings, outputDir),
  listJobs: (): Promise<ExportJob[]> => ipcRenderer.invoke(IPC.listJobs),
  startQueue: (): Promise<void> => ipcRenderer.invoke(IPC.startQueue),
  pauseQueue: (): Promise<void> => ipcRenderer.invoke(IPC.pauseQueue),
  resumeQueue: (): Promise<void> => ipcRenderer.invoke(IPC.resumeQueue),
  cancelJob: (id: string): Promise<void> => ipcRenderer.invoke(IPC.cancelJob, id),
  cancelAll: (): Promise<void> => ipcRenderer.invoke(IPC.cancelAll),
  retryJob: (id: string): Promise<void> => ipcRenderer.invoke(IPC.retryJob, id),
  removeJob: (id: string): Promise<void> => ipcRenderer.invoke(IPC.removeJob, id),
  clearFinished: (): Promise<void> => ipcRenderer.invoke(IPC.clearFinished),
  onJobEvent: (cb: (e: JobEvent) => void): (() => void) => {
    const listener = (_: unknown, ev: JobEvent) => cb(ev)
    ipcRenderer.on(IPC.jobEvent, listener)
    return () => ipcRenderer.removeListener(IPC.jobEvent, listener)
  },

  // exportação
  pickOutputDir: (): Promise<string | null> => ipcRenderer.invoke(IPC.pickOutputDir),
  resolvePreview: (
    mediaId: string,
    settings: ExportSettings
  ): Promise<{ resolvedMode: 'fast' | 'precise'; reason: string } | null> =>
    ipcRenderer.invoke(IPC.resolvePreview, mediaId, settings),
  estimateName: (
    template: string,
    ctx: { name: string; index: number; startUs: number; endUs: number; src: string }
  ): Promise<string> => ipcRenderer.invoke(IPC.estimateName, template, ctx),
  openPath: (p: string): Promise<void> => ipcRenderer.invoke(IPC.openPath, p),
  showInFolder: (p: string): Promise<void> => ipcRenderer.invoke(IPC.showInFolder, p),

  // sistema
  getHardware: (): Promise<HardwareInfo> => ipcRenderer.invoke(IPC.getHardware),
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke(IPC.getSettings),
  saveSettings: (s: AppSettings): Promise<boolean> => ipcRenderer.invoke(IPC.saveSettings, s),
  pickDirectory: (title: string): Promise<string | null> =>
    ipcRenderer.invoke(IPC.pickDirectory, title)
}

export type ClipForgeApi = typeof api

contextBridge.exposeInMainWorld('clipforge', api)
