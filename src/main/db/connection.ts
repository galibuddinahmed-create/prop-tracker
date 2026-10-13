import Database from 'better-sqlite3'
import { migrate } from './migrations'

export type DB = Database.Database

export function openDatabase(file: string): DB {
  const db = new Database(file)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  migrate(db)
  return db
}

/** True when the file is a SQLite database with the Prop Tracker tables. */
export function looksLikePropTrackerDb(file: string): boolean {
  let probe: DB | null = null
  try {
    probe = new Database(file, { readonly: true, fileMustExist: true })
    const tables = probe
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`)
      .all()
      .map((r) => (r as { name: string }).name)
    return ['firms', 'accounts', 'stages', 'transactions'].every((t) => tables.includes(t))
  } catch {
    return false
  } finally {
    probe?.close()
  }
}
