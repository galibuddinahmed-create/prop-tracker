import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { copyFileSync, existsSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { API_METHODS, type Api } from '@shared/api'
import { closeDb, db, dbPath, getSettings, setSettings } from './appDb'
import { backupTo, exportCsv } from './backup'
import { looksLikePropTrackerDb } from './db/connection'
import * as accounts from './db/repos/accounts'
import * as firms from './db/repos/firms'
import * as stages from './db/repos/stages'
import * as txs from './db/repos/transactions'
import * as flows from './db/workflows'
import { getUsdRate } from './fx'

type Handlers = { [K in keyof Api]: (...args: Parameters<Api[K]>) => ReturnType<Api[K]> | Awaited<ReturnType<Api[K]>> }

function parentWindow(): BrowserWindow | undefined {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
}

async function pickFolder(title: string, defaultPath?: string): Promise<string | null> {
  const win = parentWindow()
  const opts = { title, defaultPath, properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[] }
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
  return res.canceled || !res.filePaths[0] ? null : res.filePaths[0]
}

const handlers: Handlers = {
  listFirms: () => firms.listFirms(db()),
  saveFirm: (input) => firms.saveFirm(db(), input),
  deleteFirm: (id) => firms.deleteFirm(db(), id),

  listAccounts: () => flows.listAccountSummaries(db()),
  getAccount: (id) => flows.getAccountDetail(db(), id),
  createAccount: (input) => flows.createAccount(db(), input),
  updateAccount: (id, input) => {
    flows.validateAccount(db(), input)
    accounts.updateAccount(db(), id, input)
  },
  deleteAccount: (id) => accounts.deleteAccount(db(), id),

  passStage: (input) => flows.passStage(db(), input),
  failStage: (input) => flows.failStage(db(), input),
  retryStage: (input) => flows.retryStage(db(), input),
  updateStage: (input) => stages.updateStage(db(), input),
  deleteStage: (id) => flows.deleteStage(db(), id),

  addTransaction: (input) => {
    txs.insertTransaction(db(), input)
  },
  updateTransaction: (id, input) => txs.updateTransaction(db(), id, input),
  deleteTransaction: (id) => txs.deleteTransaction(db(), id),
  addPayout: (input) => flows.addPayout(db(), input),
  listTransactions: (types) => txs.listTransactionRows(db(), types),

  searchLogin: (q) => stages.searchLogin(db(), q),
  getDashboard: () => flows.getDashboard(db()),
  getUsdRate: (currency, date) => getUsdRate(db(), currency, date),

  getSettings: () => getSettings(),
  setSettings: (patch) => setSettings(patch),
  chooseBackupFolder: async () => {
    const folder = await pickFolder('Choose a backup folder', getSettings().backupFolder)
    if (folder) setSettings({ backupFolder: folder })
    return folder
  },
  backupNow: async () => {
    const folder = getSettings().backupFolder || (await pickFolder('Choose a backup folder'))
    if (!folder) return null
    return backupTo(db(), folder, 'manual')
  },
  restoreBackup: async () => {
    const win = parentWindow()
    const openOpts = {
      title: 'Restore a Prop Tracker backup',
      defaultPath: getSettings().backupFolder,
      filters: [{ name: 'Prop Tracker backup', extensions: ['db'] }],
      properties: ['openFile'] as 'openFile'[]
    }
    const pick = win ? await dialog.showOpenDialog(win, openOpts) : await dialog.showOpenDialog(openOpts)
    const file = pick.filePaths[0]
    if (pick.canceled || !file) return false
    if (!looksLikePropTrackerDb(file)) throw new Error('That file is not a Prop Tracker backup')

    const confirmOpts = {
      type: 'warning' as const,
      buttons: ['Replace my data', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      title: 'Restore backup',
      message: 'Replace all current data with this backup?',
      detail: 'A safety copy of your current data is saved first, in the "safety-backups" folder next to the database.'
    }
    const answer = win ? await dialog.showMessageBox(win, confirmOpts) : await dialog.showMessageBox(confirmOpts)
    if (answer.response !== 0) return false

    await backupTo(db(), join(app.getPath('userData'), 'safety-backups'), 'pre-restore')
    closeDb()
    // Stale WAL files from the old database must not be replayed onto the restored one.
    for (const suffix of ['-wal', '-shm']) rmSync(dbPath() + suffix, { force: true })
    copyFileSync(file, dbPath())
    db() // reopen and migrate older backups to the current schema
    return true
  },
  exportCsv: async () => {
    const folder = await pickFolder('Choose where to save the CSV export', getSettings().backupFolder)
    return folder ? exportCsv(db(), folder) : null
  },
  getAppInfo: () => ({ version: app.getVersion(), dbPath: dbPath() }),
  openPath: async (path) => {
    if (!existsSync(path)) throw new Error('That location no longer exists')
    if (statSync(path).isDirectory()) await shell.openPath(path)
    else shell.showItemInFolder(path)
  }
}

export function registerIpc(): void {
  for (const name of API_METHODS) {
    const handler = handlers[name] as (...args: unknown[]) => unknown
    ipcMain.handle(`api:${name}`, (_event, ...args: unknown[]) => handler(...args))
  }
}
