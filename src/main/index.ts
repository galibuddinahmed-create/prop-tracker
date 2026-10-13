import { app, BrowserWindow, dialog, shell } from 'electron'
import { join } from 'node:path'
import { closeDb, db, getSettings } from './appDb'
import { backupTo } from './backup'
import { registerIpc } from './ipc'
import icon from '../../build/icon.png?asset'

// Optional data folder override, e.g. for a portable copy or a throwaway test profile.
if (process.env['PROP_TRACKER_DATA_DIR']) app.setPath('userData', process.env['PROP_TRACKER_DATA_DIR'])

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    show: false,
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    title: 'Prop Tracker',
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  mainWindow.on('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => (mainWindow = null))

  // Links (e.g. firm websites) open in the default browser, never inside the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://') && !url.startsWith(process.env['ELECTRON_RENDERER_URL'] ?? '\0')) e.preventDefault()
  })

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

async function autoBackup(): Promise<void> {
  try {
    const { autoBackupOnQuit, backupFolder } = getSettings()
    if (autoBackupOnQuit && backupFolder) await backupTo(db(), backupFolder, 'auto')
  } catch (e) {
    console.error('Auto-backup failed:', e)
  }
}

// One instance only: two copies writing the same database would be asking for trouble.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    app.setAppUserModelId('com.galib.proptracker')
    try {
      db()
    } catch (e) {
      dialog.showErrorBox('Prop Tracker could not open its database', String(e))
      app.quit()
      return
    }
    registerIpc()
    createWindow()
  })

  // Every quit path (closing the window, app.quit, Windows shutdown) passes through before-quit:
  // hold the quit once, take the automatic backup, then let it continue.
  let backedUp = false
  app.on('before-quit', (e) => {
    if (backedUp) return
    e.preventDefault()
    backedUp = true
    void autoBackup().finally(() => {
      closeDb()
      app.quit()
    })
  })
  app.on('window-all-closed', () => app.quit())
}
