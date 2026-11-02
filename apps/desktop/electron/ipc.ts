import { ipcMain, dialog, shell, BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { IPC } from '@shared-types/ipc'
import { probeFile } from '@media-engine/ffprobe'
import { getHardwareInfo } from "@hardware-manager/index"
import { getThumbnailStrip } from '@media-engine/thumbnails'
import { getWaveform } from '@media-engine/waveform'
import { getKeyframes, detectScenes, detectSilences } from '@media-engine/analysis'
import { ensurePlayablePreview, mediaUrl } from '@media-engine/preview'
import { jobManager } from '@job-manager/jobManager'
import * as repo from '@storage/repos'
import { getEffectiveSettings, saveSettings } from './settings'
import {
  fileExists,
  hasAllowedExtension,
  isInside,
  uniqueOutputPath
} from '@core/paths'
import { buildExportPlan, expandNameTemplate } from '@export-engine/exportPlan'
import type {
  AppSettings,
  ExportSettings,
  ImportResult,
  Segment
} from '@shared-types/types'

const VIDEO_EXTENSIONS = ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v', 'mpeg', 'mpg', 'ts', 'mts']
const MAX_IMPORT_BATCH = 100

/** Importa e analisa uma lista de caminhos (validação real via ffprobe). */
async function importPaths(paths: string[], projectId: string | null): Promise<ImportResult> {
  const imported = []
  const skipped: { path: string; reason: string }[] = []
  const existing = new Set(repo.listMedia(projectId).map((m) => m.path))

  for (const p of paths.slice(0, MAX_IMPORT_BATCH)) {
    const resolved = path.resolve(p)
    if (!fileExists(resolved)) {
      skipped.push({ path: p, reason: 'Arquivo não encontrado.' })
      continue
    }
    if (!hasAllowedExtension(resolved)) {
      skipped.push({ path: p, reason: 'Extensão não suportada.' })
      continue
    }
    if (existing.has(resolved)) {
      skipped.push({ path: p, reason: 'Arquivo já importado.' })
      continue
    }
    const info = await probeFile(resolved)
    if (!info.valid) {
      skipped.push({ path: p, reason: info.error ?? 'Arquivo inválido.' })
      continue
    }
    imported.push(repo.upsertMedia(info, projectId))
    existing.add(resolved)
  }
  return { imported, skipped }
}

async function collectVideosFromDir(dir: string, includeSubdirs: boolean): Promise<string[]> {
  const results: string[] = []
  const entries = await fs.promises.readdir(dir, { withFileTypes: true })
  for (const e of entries) {
    const full = path.join(dir, e.name)
    if (e.isDirectory() && includeSubdirs) {
      results.push(...(await collectVideosFromDir(full, true)))
    } else if (e.isFile() && hasAllowedExtension(full)) {
      results.push(full)
    }
  }
  return results
}

export function registerIpcHandlers(): void {
  // ---------------- importação ----------------
  ipcMain.handle(IPC.importPickFiles, async (e, projectId: string | null) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const res = await dialog.showOpenDialog(win!, {
      title: 'Importar vídeos',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Vídeos', extensions: VIDEO_EXTENSIONS }]
    })
    if (res.canceled) return { imported: [], skipped: [] }
    return importPaths(res.filePaths, projectId)
  })

  ipcMain.handle(IPC.importPickDirectory, async (e, projectId: string | null, includeSubdirs: boolean) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const res = await dialog.showOpenDialog(win!, {
      title: 'Importar pasta de vídeos',
      properties: ['openDirectory']
    })
    if (res.canceled || !res.filePaths[0]) return { imported: [], skipped: [] }
    const files = await collectVideosFromDir(res.filePaths[0], includeSubdirs)
    return importPaths(files, projectId)
  })

  ipcMain.handle(IPC.importPaths, (_e, paths: string[], projectId: string | null) =>
    importPaths(paths, projectId)
  )

  ipcMain.handle(IPC.probeFile, (_e, filePath: string) => probeFile(filePath))
  ipcMain.handle(IPC.mediaExists, (_e, filePath: string) => fileExists(filePath))
  ipcMain.handle(IPC.relocateMedia, async (e, mediaId: string) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const res = await dialog.showOpenDialog(win!, {
      title: 'Relocalizar arquivo',
      properties: ['openFile'],
      filters: [{ name: 'Vídeos', extensions: VIDEO_EXTENSIONS }]
    })
    if (res.canceled || !res.filePaths[0]) return null
    const info = await probeFile(res.filePaths[0])
    if (!info.valid) return { error: info.error }
    repo.relocateMedia(mediaId, res.filePaths[0])
    return info
  })

  // ---------------- preview / thumbnails / waveform ----------------
  ipcMain.handle(IPC.getMediaUrl, async (_e, mediaId: string) => {
    const media = repo.getMedia(mediaId)
    if (!media) return null
    const { path: playPath, transcoded } = await ensurePlayablePreview(media)
    return { url: mediaUrl(playPath), transcoded }
  })

  ipcMain.handle(IPC.getThumbnails, async (_e, mediaId: string, intervalSec?: number) => {
    const media = repo.getMedia(mediaId)
    if (!media) return null
    const strip = await getThumbnailStrip(media, intervalSec ?? getEffectiveSettings().thumbnailIntervalSec)
    // converte paths locais em URLs do servidor de mídia
    return {
      ...strip,
      tiles: strip.tiles.map((t) => ({
        ...t,
        url: mediaUrl(t.url.replace('clipforge-thumb://', ''))
      }))
    }
  })

  ipcMain.handle(IPC.getWaveform, (_e, mediaId: string) => {
    const media = repo.getMedia(mediaId)
    return media ? getWaveform(media) : null
  })

  ipcMain.handle(IPC.getKeyframes, (_e, mediaId: string) => {
    const media = repo.getMedia(mediaId)
    return media ? getKeyframes(media) : []
  })

  ipcMain.handle(IPC.detectScenes, (_e, mediaId: string, threshold?: number) => {
    const media = repo.getMedia(mediaId)
    return media ? detectScenes(media, threshold) : []
  })

  ipcMain.handle(IPC.detectSilences, (_e, mediaId: string, noiseDb?: number, minDur?: number) => {
    const media = repo.getMedia(mediaId)
    return media ? detectSilences(media, noiseDb, minDur) : []
  })

  // ---------------- projetos ----------------
  ipcMain.handle(IPC.listProjects, () => repo.listProjects())
  ipcMain.handle(IPC.createProject, (_e, name: string) => repo.createProject(name))
  ipcMain.handle(IPC.renameProject, (_e, id: string, name: string) => repo.renameProject(id, name))
  ipcMain.handle(IPC.deleteProject, (_e, id: string) => repo.deleteProject(id))
  ipcMain.handle(IPC.getProjectMedia, (_e, projectId?: string | null) => repo.listMedia(projectId))
  ipcMain.handle(IPC.listSegments, (_e, projectId: string) => repo.listSegments(projectId))
  ipcMain.handle(IPC.saveSegments, (_e, projectId: string, segments: Segment[]) => {
    repo.saveSegments(projectId, segments)
    return true
  })

  // ---------------- fila ----------------
  ipcMain.handle(
    IPC.enqueueSegments,
    (_e, projectId: string, segments: Segment[], settings: ExportSettings, outputDir: string) =>
      jobManager.enqueueSegments(projectId, segments, settings, outputDir)
  )
  ipcMain.handle(IPC.listJobs, () => jobManager.listJobs())
  ipcMain.handle(IPC.startQueue, () => jobManager.start())
  ipcMain.handle(IPC.pauseQueue, () => jobManager.pause())
  ipcMain.handle(IPC.resumeQueue, () => jobManager.resume())
  ipcMain.handle(IPC.cancelJob, (_e, id: string) => jobManager.cancelJob(id))
  ipcMain.handle(IPC.cancelAll, () => jobManager.cancelAll())
  ipcMain.handle(IPC.retryJob, (_e, id: string) => jobManager.retryJob(id))
  ipcMain.handle(IPC.removeJob, (_e, id: string) => jobManager.removeJob(id))
  ipcMain.handle(IPC.clearFinished, () => jobManager.clearFinished())

  // ---------------- exportação ----------------
  ipcMain.handle(IPC.pickOutputDir, async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const res = await dialog.showOpenDialog(win!, {
      title: 'Pasta de destino',
      properties: ['openDirectory', 'createDirectory']
    })
    return res.canceled ? null : res.filePaths[0]
  })

  ipcMain.handle(IPC.resolvePreview, (_e, mediaId: string, settings: ExportSettings) => {
    const media = repo.getMedia(mediaId)
    if (!media) return null
    const plan = buildExportPlan(media, { startUs: 0, endUs: media.durationUs }, settings, '/tmp/out')
    return { resolvedMode: plan.resolvedMode, reason: plan.reason }
  })

  ipcMain.handle(IPC.estimateName, (_e, template: string, ctx: { name: string; index: number; startUs: number; endUs: number; src: string }) =>
    expandNameTemplate(template, ctx)
  )

  ipcMain.handle(IPC.openPath, (_e, p: string) => shell.openPath(p))
  ipcMain.handle(IPC.showInFolder, (_e, p: string) => shell.showItemInFolder(p))

  // ---------------- sistema ----------------
  ipcMain.handle(IPC.getHardware, () => getHardwareInfo())

  ipcMain.handle(IPC.getSettings, () => getEffectiveSettings())
  ipcMain.handle(IPC.saveSettings, (_e, s: AppSettings) => {
    saveSettings(s)
    jobManager.setConcurrency(s.concurrency)
    return true
  })

  ipcMain.handle(IPC.pickDirectory, async (e, title: string) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const res = await dialog.showOpenDialog(win!, {
      title,
      properties: ['openDirectory', 'createDirectory']
    })
    return res.canceled ? null : res.filePaths[0]
  })

  // guarda de segurança: nunca servir arquivos fora de paths conhecidos via fs direto
  ipcMain.handle('sys:check-path', (_e, root: string, candidate: string) =>
    isInside(root, candidate)
  )
}
