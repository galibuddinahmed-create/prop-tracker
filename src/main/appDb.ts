import { app } from 'electron'
import { join } from 'node:path'
import type { Settings } from '@shared/types'
import { openDatabase, type DB } from './db/connection'

let current: DB | null = null

export function dbPath(): string {
  return join(app.getPath('userData'), 'prop-tracker.db')
}

/** The live database, opened (and migrated) on first use. */
export function db(): DB {
  if (!current) current = openDatabase(dbPath())
  return current
}

export function closeDb(): void {
  current?.close()
  current = null
}

function defaultSettings(): Settings {
  return {
    backupFolder: join(app.getPath('documents'), 'Prop Tracker Backups'),
    autoBackupOnQuit: true
  }
}

export function getSettings(): Settings {
  const rows = db().prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
  const stored = Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)]))
  return { ...defaultSettings(), ...stored }
}

export function setSettings(patch: Partial<Settings>): Settings {
  const upsert = db().prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
  const allowed = Object.keys(defaultSettings())
  db().transaction(() => {
    for (const [key, value] of Object.entries(patch)) {
      if (allowed.includes(key)) upsert.run(key, JSON.stringify(value))
    }
  })()
  return getSettings()
}
