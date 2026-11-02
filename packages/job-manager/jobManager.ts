import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import fs from 'node:fs'
import { runFfmpeg, type RunHandle } from '@media-engine/ffmpeg'
import { buildExportPlan, expandNameTemplate } from '@export-engine/exportPlan'
import { ensureDir, uniqueOutputPath } from '@core/paths'
import * as repo from '@storage/repos'
import { getMedia } from '@storage/repos'
import type { JobEvent } from '@shared-types/ipc'
import type { ExportJob, ExportSettings, Segment } from '@shared-types/types'

/**
 * Job Manager — fila persistente de exportações com concorrência controlada.
 * Cada exportação é um Job gravado no SQLite; ffmpeg roda como processo filho
 * independente e o progresso real vem de `-progress pipe:1`.
 */
export class JobManager extends EventEmitter {
  private running = new Map<string, RunHandle>()
  private queueRunning = false
  private paused = false
  private concurrency = 2

  setConcurrency(n: number): void {
    this.concurrency = Math.max(1, Math.min(8, Math.floor(n) || 1))
  }

  private emitJob(event: JobEvent): void {
    this.emit('job-event', event)
  }

  /** Enfileira segmentos de um projeto para exportação. */
  enqueueSegments(
    projectId: string,
    segments: Segment[],
    settings: ExportSettings,
    outputDir: string
  ): ExportJob[] {
    const dir = ensureDir(outputDir || repo.getSetting<string>('defaultExportDir') || '')
    const jobs: ExportJob[] = []
    let index = repo.listJobs(1000).length + 1
    for (const seg of segments) {
      const media = getMedia(seg.mediaId)
      if (!media) continue
      const baseName = expandNameTemplate(settings.nameTemplate, {
        name: seg.name,
        index: index++,
        startUs: seg.startUs,
        endUs: seg.endUs,
        src: media.fileName.replace(/\.[^.]+$/, '')
      })
      const ext = settings.container
      const outputPath = uniqueOutputPath(dir, baseName, ext)
      const job: ExportJob = {
        id: randomUUID(),
        projectId,
        mediaId: seg.mediaId,
        segmentId: seg.id,
        clipName: seg.name,
        mediaPath: media.path,
        startUs: seg.startUs,
        endUs: seg.endUs,
        settings,
        outputPath,
        status: 'pending',
        progress: 0,
        speedX: null,
        pid: null,
        error: null,
        createdAt: Date.now(),
        startedAt: null,
        finishedAt: null
      }
      repo.insertJob(job)
      jobs.push(job)
      this.emitJob({ jobId: job.id, status: 'pending' })
    }
    return jobs
  }

  listJobs(): ExportJob[] {
    return repo.listJobs()
  }

  /** Retoma jobs 'interrupted' (queda anterior) para a fila. */
  recoverInterrupted(): number {
    const interrupted = repo.listJobs().filter((j) => j.status === 'interrupted')
    for (const j of interrupted) {
      repo.updateJob(j.id, { status: 'pending', progress: 0, error: 'Recuperado após encerramento inesperado.' })
      this.emitJob({ jobId: j.id, status: 'pending' })
    }
    return interrupted.length
  }

  start(): void {
    this.queueRunning = true
    this.paused = false
    void this.pump()
  }

  pause(): void {
    this.paused = true
    for (const [id, handle] of this.running) {
      handle.cancel()
      repo.updateJob(id, { status: 'paused', pid: null })
      this.emitJob({ jobId: id, status: 'paused' })
    }
    this.running.clear()
  }

  resume(): void {
    this.paused = false
    // jobs pausados voltam para pending
    for (const j of repo.listJobs()) {
      if (j.status === 'paused') {
        repo.updateJob(j.id, { status: 'pending' })
        this.emitJob({ jobId: j.id, status: 'pending' })
      }
    }
    this.queueRunning = true
    void this.pump()
  }

  async cancelJob(id: string): Promise<void> {
    const handle = this.running.get(id)
    if (handle) {
      handle.cancel()
      this.running.delete(id)
    }
    repo.updateJob(id, { status: 'cancelled', pid: null, finishedAt: Date.now() })
    this.emitJob({ jobId: id, status: 'cancelled' })
    // remove arquivo parcial
    const job = repo.getJob(id)
    if (job && fs.existsSync(job.outputPath)) {
      try {
        fs.unlinkSync(job.outputPath)
      } catch {
        /* ignore */
      }
    }
  }

  async cancelAll(): Promise<void> {
    this.paused = false
    this.queueRunning = false
    const pending = repo.listJobs().filter((j) => ['pending', 'paused', 'interrupted'].includes(j.status))
    for (const [id, handle] of this.running) {
      handle.cancel()
      repo.updateJob(id, { status: 'cancelled', pid: null, finishedAt: Date.now() })
      this.emitJob({ jobId: id, status: 'cancelled' })
    }
    this.running.clear()
    for (const j of pending) {
      repo.updateJob(j.id, { status: 'cancelled', finishedAt: Date.now() })
      this.emitJob({ jobId: j.id, status: 'cancelled' })
    }
  }

  retryJob(id: string): void {
    repo.updateJob(id, { status: 'pending', progress: 0, error: null, finishedAt: null })
    this.emitJob({ jobId: id, status: 'pending' })
    if (this.queueRunning) void this.pump()
  }

  removeJob(id: string): void {
    if (this.running.has(id)) return
    repo.deleteJob(id)
    this.emitJob({ jobId: id, status: 'removed' })
  }

  clearFinished(): void {
    repo.clearFinishedJobs()
  }

  isRunning(): boolean {
    return this.queueRunning
  }

  /** Dispara workers até atingir a concorrência configurada. */
  private async pump(): Promise<void> {
    if (!this.queueRunning || this.paused) return
    const pending = repo
      .listJobs()
      .filter((j) => j.status === 'pending')
      .sort((a, b) => a.createdAt - b.createdAt)

    while (this.running.size < this.concurrency && pending.length > 0 && !this.paused) {
      const job = pending.shift()!
      void this.runJob(job)
    }
    if (this.running.size === 0 && pending.length === 0) {
      this.queueRunning = false
      this.emit('queue-drained')
    }
  }

  private async runJob(job: ExportJob): Promise<void> {
    const media = getMedia(job.mediaId)
    if (!media) {
      repo.updateJob(job.id, { status: 'failed', error: 'Mídia de origem não encontrada.', finishedAt: Date.now() })
      this.emitJob({ jobId: job.id, status: 'failed', error: 'Mídia não encontrada' })
      void this.pump()
      return
    }
    if (!fs.existsSync(media.path)) {
      repo.updateJob(job.id, { status: 'failed', error: `Arquivo não encontrado: ${media.path}`, finishedAt: Date.now() })
      this.emitJob({ jobId: job.id, status: 'failed', error: 'Arquivo não encontrado' })
      void this.pump()
      return
    }

    repo.updateJob(job.id, { status: 'preparing', startedAt: Date.now() })
    this.emitJob({ jobId: job.id, status: 'preparing' })

    const plan = buildExportPlan(media, { startUs: job.startUs, endUs: job.endUs }, job.settings, job.outputPath)
    ensureDir(path.dirname(job.outputPath))

    const totalUs = Math.max(1, job.endUs - job.startUs)
    const handle = runFfmpeg(plan.args, {
      progress: (p) => {
        const progress = Math.min(1, p.outTimeUs / totalUs)
        repo.updateJob(job.id, { progress, speedX: p.speedX })
        this.emitJob({ jobId: job.id, status: 'processing', progress, speedX: p.speedX })
      }
    })

    this.running.set(job.id, handle)
    repo.updateJob(job.id, { status: 'processing', pid: handle.process.pid ?? null })
    this.emitJob({ jobId: job.id, status: 'processing', progress: 0 })

    const { code, stderrTail } = await handle.done
    this.running.delete(job.id)

    const current = repo.getJob(job.id)
    if (!current) return
    if (current.status === 'cancelled' || current.status === 'paused') {
      void this.pump()
      return
    }

    if (code === 0 && fs.existsSync(job.outputPath)) {
      if (job.settings.exportSrt) writeSrt(job)
      repo.updateJob(job.id, { status: 'completed', progress: 1, finishedAt: Date.now(), pid: null })
      this.emitJob({ jobId: job.id, status: 'completed', progress: 1, outputPath: job.outputPath })
    } else {
      const error = extractFfmpegError(stderrTail, code)
      repo.updateJob(job.id, { status: 'failed', error, finishedAt: Date.now(), pid: null })
      this.emitJob({ jobId: job.id, status: 'failed', error })
      // limpa saída parcial
      if (fs.existsSync(job.outputPath)) {
        try {
          fs.unlinkSync(job.outputPath)
        } catch {
          /* ignore */
        }
      }
    }
    void this.pump()
  }
}

/** Gera um .srt ao lado do clipe com o intervalo real do segmento (base 0). */
function writeSrt(job: ExportJob): void {
  try {
    const fmt = (us: number) => {
      const ms = Math.round(us / 1000)
      const h = Math.floor(ms / 3_600_000)
      const m = Math.floor((ms % 3_600_000) / 60_000)
      const s = Math.floor((ms % 60_000) / 1000)
      const rem = ms % 1000
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(rem).padStart(3, '0')}`
    }
    const durUs = job.endUs - job.startUs
    const srt = `1\n${fmt(0)} --> ${fmt(durUs)}\n${job.clipName}\n`
    const srtPath = job.outputPath.replace(/\.[^.]+$/, '') + '.srt'
    fs.writeFileSync(srtPath, srt, 'utf8')
  } catch {
    /* srt é best-effort, não falha o job */
  }
}

function extractFfmpegError(stderrTail: string, code: number | null): string {
  const lines = stderrTail
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /error|invalid|failed|denied|space|memory|corrupt/i.test(l))
  const detail = lines.slice(-3).join(' | ').slice(0, 500)
  return `ffmpeg encerrou com código ${code ?? 'desconhecido'}${detail ? `: ${detail}` : ''}`
}

export const jobManager = new JobManager()
