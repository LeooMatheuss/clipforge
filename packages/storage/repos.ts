import { randomUUID } from 'node:crypto'
import { queryAll, queryOne, run } from './db'
import type {
  ExportJob,
  ExportSettings,
  ImportedMedia,
  JobStatus,
  MediaInfo,
  Microseconds,
  Project,
  Segment
} from '@shared-types/types'

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

export function listProjects(): Project[] {
  return queryAll('SELECT * FROM projects ORDER BY updated_at DESC').map((r) => ({
    id: r.id as string,
    name: r.name as string,
    createdAt: r.created_at as number,
    updatedAt: r.updated_at as number
  }))
}

export function createProject(name: string): Project {
  const p: Project = { id: randomUUID(), name, createdAt: Date.now(), updatedAt: Date.now() }
  run('INSERT INTO projects (id,name,created_at,updated_at) VALUES (?,?,?,?)', [
    p.id, p.name, p.createdAt, p.updatedAt
  ])
  return p
}

export function renameProject(id: string, name: string): void {
  run('UPDATE projects SET name=?, updated_at=? WHERE id=?', [name, Date.now(), id])
}

export function deleteProject(id: string): void {
  run('DELETE FROM jobs WHERE project_id=?', [id])
  run('DELETE FROM segments WHERE project_id=?', [id])
  run('DELETE FROM media WHERE project_id=?', [id])
  run('DELETE FROM projects WHERE id=?', [id])
}

export function touchProject(id: string): void {
  run('UPDATE projects SET updated_at=? WHERE id=?', [Date.now(), id])
}

// ---------------------------------------------------------------------------
// Media
// ---------------------------------------------------------------------------

export function upsertMedia(info: MediaInfo, projectId: string | null): ImportedMedia {
  const existing = queryOne('SELECT * FROM media WHERE id=?', [info.id])
  // o mesmo arquivo importado em outro projeto vira uma linha separada —
  // nunca re-aparenta a mídia, senão o projeto anterior ficaria sem ela
  const rowId =
    existing && ((existing.project_id as string | null) ?? null) !== projectId
      ? `${info.id}::${projectId ?? 'library'}`
      : info.id
  const dup = queryOne('SELECT * FROM media WHERE id=?', [rowId])
  const importedAt = (dup?.imported_at as number) ?? Date.now()
  run(
    `INSERT OR REPLACE INTO media (id, project_id, path, file_name, info_json, missing, imported_at)
     VALUES (?,?,?,?,?,?,?)`,
    [rowId, projectId, info.path, info.fileName, JSON.stringify(info), 0, importedAt]
  )
  return { ...info, id: rowId, projectId, missing: false, importedAt }
}

export function listMedia(projectId?: string | null): ImportedMedia[] {
  const rows = projectId
    ? queryAll('SELECT * FROM media WHERE project_id=? ORDER BY imported_at, rowid', [projectId])
    : queryAll('SELECT * FROM media ORDER BY imported_at, rowid')
  return rows.map((r) => {
    const info = JSON.parse(r.info_json as string) as MediaInfo
    return {
      ...info,
      id: r.id as string,
      path: r.path as string,
      projectId: (r.project_id as string) ?? null,
      missing: Boolean(r.missing),
      importedAt: r.imported_at as number
    }
  })
}

export function getMedia(id: string): ImportedMedia | null {
  const r = queryOne('SELECT * FROM media WHERE id=?', [id])
  if (!r) return null
  const info = JSON.parse(r.info_json as string) as MediaInfo
  return {
    ...info,
    projectId: (r.project_id as string) ?? null,
    missing: Boolean(r.missing),
    importedAt: r.imported_at as number
  }
}

export function markMediaMissing(id: string, missing: boolean): void {
  run('UPDATE media SET missing=? WHERE id=?', [missing ? 1 : 0, id])
}

export function relocateMedia(id: string, newPath: string): void {
  const r = queryOne('SELECT info_json FROM media WHERE id=?', [id])
  if (!r) return
  const info = JSON.parse(r.info_json as string) as MediaInfo
  info.path = newPath
  run('UPDATE media SET path=?, file_name=?, info_json=?, missing=0 WHERE id=?', [
    newPath,
    newPath.split('/').pop() ?? newPath,
    JSON.stringify(info),
    id
  ])
}

// ---------------------------------------------------------------------------
// Segments
// ---------------------------------------------------------------------------

export function listSegments(projectId: string): Segment[] {
  return queryAll('SELECT * FROM segments WHERE project_id=? ORDER BY ord, created_at, rowid', [
    projectId
  ]).map((r) => ({
    id: r.id as string,
    projectId: r.project_id as string,
    mediaId: r.media_id as string,
    name: r.name as string,
    startUs: r.start_us as Microseconds,
    endUs: r.end_us as Microseconds,
    order: r.ord as number,
    createdAt: r.created_at as number
  }))
}

/** Substitui todos os segmentos de um projeto (salvamento em lote, simples e atômico). */
export function saveSegments(projectId: string, segments: Segment[]): void {
  run('DELETE FROM segments WHERE project_id=?', [projectId])
  for (const s of segments) {
    run(
      'INSERT INTO segments (id,project_id,media_id,name,start_us,end_us,ord,created_at) VALUES (?,?,?,?,?,?,?,?)',
      [s.id, projectId, s.mediaId, s.name, s.startUs, s.endUs, s.order, s.createdAt]
    )
  }
  touchProject(projectId)
}

// ---------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------

function rowToJob(r: Record<string, unknown>): ExportJob {
  return {
    id: r.id as string,
    projectId: r.project_id as string,
    mediaId: r.media_id as string,
    segmentId: r.segment_id as string,
    clipName: r.clip_name as string,
    mediaPath: r.media_path as string,
    startUs: r.start_us as Microseconds,
    endUs: r.end_us as Microseconds,
    settings: JSON.parse(r.settings_json as string) as ExportSettings,
    outputPath: r.output_path as string,
    status: r.status as JobStatus,
    progress: r.progress as number,
    speedX: (r.speed_x as number) ?? null,
    pid: (r.pid as number) ?? null,
    error: (r.error as string) ?? null,
    createdAt: r.created_at as number,
    startedAt: (r.started_at as number) ?? null,
    finishedAt: (r.finished_at as number) ?? null
  }
}

export function insertJob(job: ExportJob): void {
  run(
    `INSERT INTO jobs (id,project_id,media_id,segment_id,clip_name,media_path,start_us,end_us,
      settings_json,output_path,status,progress,speed_x,pid,error,created_at,started_at,finished_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      job.id, job.projectId, job.mediaId, job.segmentId, job.clipName, job.mediaPath,
      job.startUs, job.endUs, JSON.stringify(job.settings), job.outputPath, job.status,
      job.progress, job.speedX, job.pid, job.error, job.createdAt, job.startedAt, job.finishedAt
    ]
  )
}

export function updateJob(id: string, patch: Partial<ExportJob>): void {
  const map: Record<string, string> = {
    status: 'status',
    progress: 'progress',
    speedX: 'speed_x',
    pid: 'pid',
    error: 'error',
    outputPath: 'output_path',
    startedAt: 'started_at',
    finishedAt: 'finished_at'
  }
  const sets: string[] = []
  const params: (string | number | null)[] = []
  for (const [k, col] of Object.entries(map)) {
    if (k in patch) {
      sets.push(`${col}=?`)
      const v = patch[k as keyof ExportJob]
      params.push(v === undefined ? null : (v as string | number | null))
    }
  }
  if (!sets.length) return
  params.push(id)
  run(`UPDATE jobs SET ${sets.join(',')} WHERE id=?`, params)
}

export function getJob(id: string): ExportJob | null {
  const r = queryOne('SELECT * FROM jobs WHERE id=?', [id])
  return r ? rowToJob(r) : null
}

export function listJobs(limit = 500): ExportJob[] {
  return queryAll('SELECT * FROM jobs ORDER BY created_at DESC, rowid DESC LIMIT ?', [limit]).map(rowToJob)
}

export function deleteJob(id: string): void {
  run('DELETE FROM jobs WHERE id=?', [id])
}

export function clearFinishedJobs(): void {
  run(`DELETE FROM jobs WHERE status IN ('completed','cancelled','failed')`, [])
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export function getSetting<T>(key: string): T | null {
  const r = queryOne('SELECT value_json FROM settings WHERE key=?', [key])
  return r ? (JSON.parse(r.value_json as string) as T) : null
}

export function setSetting(key: string, value: unknown): void {
  run('INSERT OR REPLACE INTO settings (key,value_json) VALUES (?,?)', [
    key,
    JSON.stringify(value)
  ])
}
