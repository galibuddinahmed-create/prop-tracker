import { contextBridge, ipcRenderer } from 'electron'
import { API_METHODS } from '../shared/api'

// Exposes a typed `window.api` whose methods forward to ipcMain handlers in src/main/ipc.ts.
const api = Object.fromEntries(
  API_METHODS.map((name) => [name, (...args: unknown[]) => ipcRenderer.invoke(`api:${name}`, ...args)])
)

contextBridge.exposeInMainWorld('api', api)
