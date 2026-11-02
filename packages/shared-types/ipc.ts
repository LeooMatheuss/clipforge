/**
 * Nomes de canais IPC e contrato da API exposta ao renderer.
 * O renderer nunca executa comandos do SO: toda operação passa por aqui.
 */

export const IPC = {
  // mídia / importação
  importPickFiles: 'media:import-pick',
  importPickDirectory: 'media:import-dir',
  importPaths: 'media:import-paths',
  probeFile: 'media:probe',
  getMediaUrl: 'media:url',
  mediaExists: 'media:exists',
  relocateMedia: 'media:relocate',

  // thumbnails / waveform
  getThumbnails: 'media:thumbnails',
  getWaveform: 'media:waveform',

  // análise de conteúdo
  getKeyframes: 'media:keyframes',
  detectScenes: 'media:detect-scenes',
  detectSilences: 'media:detect-silences',

  // projetos
  listProjects: 'project:list',
  createProject: 'project:create',
  renameProject: 'project:rename',
  deleteProject: 'project:delete',
  getProjectMedia: 'project:media',
  listSegments: 'project:segments',
  saveSegments: 'project:save-segments',

  // fila / jobs
  enqueueSegments: 'jobs:enqueue',
  listJobs: 'jobs:list',
  startQueue: 'jobs:start',
  pauseQueue: 'jobs:pause',
  resumeQueue: 'jobs:resume',
  cancelJob: 'jobs:cancel',
  cancelAll: 'jobs:cancel-all',
  retryJob: 'jobs:retry',
  removeJob: 'jobs:remove',
  clearFinished: 'jobs:clear-finished',
  jobEvent: 'jobs:event', // main -> renderer (push)

  // exportação
  pickOutputDir: 'export:pick-dir',
  resolvePreview: 'export:resolve-preview',
  estimateName: 'export:estimate-name',
  openPath: 'export:open-path',
  showInFolder: 'export:show-in-folder',

  // sistema
  getHardware: 'sys:hardware',
  getSettings: 'settings:get',
  saveSettings: 'settings:save',
  pickDirectory: 'sys:pick-dir'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]

/** Evento de progresso/estado de um job, enviado do main ao renderer. */
export interface JobEvent {
  jobId: string
  status?: string
  progress?: number
  speedX?: number | null
  error?: string | null
  outputPath?: string
}
