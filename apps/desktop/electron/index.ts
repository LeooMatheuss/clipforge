import { app, BrowserWindow, shell } from 'electron'
import path from 'node:path'
import { openDb, closeDb } from '@storage/db'
import { startPreviewServer, stopPreviewServer } from '@media-engine/preview'
import { registerIpcHandlers } from './ipc'
import { jobManager } from '@job-manager/jobManager'
import { IPC } from '@shared-types/ipc'
import { getEffectiveSettings } from './settings'

const isDev = !!process.env.ELECTRON_RENDERER_URL

let mainWindow: BrowserWindow | null = null

async function createWindow(): Promise<void> {
  const settings = getEffectiveSettings()
  jobManager.setConcurrency(settings.concurrency)

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 660,
    backgroundColor: '#0b0d12',
    title: 'ClipForge',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true
    }
  })

  // links externos sempre no browser do SO — nunca na janela privilegiada
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  // progresso dos jobs -> renderer
  jobManager.on('job-event', (event) => {
    mainWindow?.webContents.send(IPC.jobEvent, event)
  })

  if (isDev) {
    await mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL!)
  } else {
    await mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  await openDb()
  await startPreviewServer()
  registerIpcHandlers()
  // recupera jobs interrompidos por fechamento inesperado
  const recovered = jobManager.recoverInterrupted()
  if (recovered > 0) {
    console.log(`[clipforge] ${recovered} job(s) recuperado(s) para a fila`)
  }
  await createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow()
  })
})

app.on('window-all-closed', () => {
  app.quit()
})

app.on('before-quit', () => {
  // marca jobs em execução como interrompidos para recuperação no próximo start
  void jobManager.cancelAll()
  stopPreviewServer()
  closeDb()
})
