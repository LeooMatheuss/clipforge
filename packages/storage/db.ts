import initSqlJs, { type Database } from 'sql.js'
import fs from 'node:fs'
import path from 'node:path'
import { dbPath } from '@core/paths'

/**
 * Camada de persistência SQLite via sql.js (SQLite real compilado em WASM —
 * mesmas garantias do SQLite nativo, sem rebuild de módulo nativo p/ Electron).
 * O arquivo é persistido em userData/clipforge.db com flush debounceado.
 */
let db: Database | null = null
let saveTimer: NodeJS.Timeout | null = null

const SCHEMA = `
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  info_json TEXT NOT NULL,
  missing INTEGER NOT NULL DEFAULT 0,
  imported_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_project ON media(project_id);
CREATE TABLE IF NOT EXISTS segments (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  media_id TEXT NOT NULL,
  name TEXT NOT NULL,
  start_us INTEGER NOT NULL,
  end_us INTEGER NOT NULL,
  ord INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_segments_project ON segments(project_id);
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  media_id TEXT NOT NULL,
  segment_id TEXT NOT NULL,
  clip_name TEXT NOT NULL,
  media_path TEXT NOT NULL,
  start_us INTEGER NOT NULL,
  end_us INTEGER NOT NULL,
  settings_json TEXT NOT NULL,
  output_path TEXT NOT NULL,
  status TEXT NOT NULL,
  progress REAL NOT NULL DEFAULT 0,
  speed_x REAL,
  pid INTEGER,
  error TEXT,
  created_at INTEGER NOT NULL,
  started_at INTEGER,
  finished_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL
);
`

export async function openDb(): Promise<Database> {
  if (db) return db
  const SQL = await initSqlJs({
    locateFile: (file: string) =>
      path.join(path.dirname(require.resolve('sql.js')), file)
  })
  const file = dbPath()
  if (fs.existsSync(file)) {
    const buf = fs.readFileSync(file)
    db = new SQL.Database(buf)
  } else {
    db = new SQL.Database()
  }
  db.run(SCHEMA)
  // recuperação: jobs que estavam processando quando o app fechou -> interrupted
  db.run(
    `UPDATE jobs SET status='interrupted', pid=NULL WHERE status IN ('processing','preparing')`
  )
  scheduleSave()
  return db
}

export function getDb(): Database {
  if (!db) throw new Error('DB não inicializado — chamar openDb() antes.')
  return db
}

export function scheduleSave(): void {
  if (saveTimer) return
  saveTimer = setTimeout(flushDb, 500)
  saveTimer.unref?.()
}

export function flushDb(): void {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  if (!db) return
  const file = dbPath()
  const data = db.export()
  const tmp = `${file}.tmp`
  fs.writeFileSync(tmp, Buffer.from(data))
  fs.renameSync(tmp, file)
}

export function closeDb(): void {
  flushDb()
  db?.close()
  db = null
}

// helpers ------------------------------------------------------------------

type Row = Record<string, unknown>

export function queryAll(sql: string, params: (string | number | null)[] = []): Row[] {
  const stmt = getDb().prepare(sql)
  try {
    stmt.bind(params)
    const rows: Row[] = []
    while (stmt.step()) rows.push(stmt.getAsObject() as Row)
    return rows
  } finally {
    stmt.free()
  }
}

export function queryOne(sql: string, params: (string | number | null)[] = []): Row | null {
  return queryAll(sql, params)[0] ?? null
}

export function run(sql: string, params: (string | number | null)[] = []): void {
  getDb().run(sql, params)
  scheduleSave()
}
