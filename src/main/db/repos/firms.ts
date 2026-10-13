import type { Firm, FirmInput } from '@shared/types'
import type { DB } from '../connection'

interface FirmRow {
  id: number
  name: string
  website: string
  notes: string
  new_login_per_phase: number
  new_login_on_funded: number
  new_login_per_funded_cycle: number
}

function toFirm(r: FirmRow): Firm {
  return {
    id: r.id,
    name: r.name,
    website: r.website,
    notes: r.notes,
    newLoginPerPhase: !!r.new_login_per_phase,
    newLoginOnFunded: !!r.new_login_on_funded,
    newLoginPerFundedCycle: !!r.new_login_per_funded_cycle
  }
}

export function listFirms(db: DB): Firm[] {
  return (db.prepare('SELECT * FROM firms ORDER BY name COLLATE NOCASE').all() as FirmRow[]).map(toFirm)
}

export function getFirm(db: DB, id: number): Firm {
  const row = db.prepare('SELECT * FROM firms WHERE id = ?').get(id) as FirmRow | undefined
  if (!row) throw new Error(`Firm ${id} not found`)
  return toFirm(row)
}

export function saveFirm(db: DB, input: FirmInput): Firm {
  const name = input.name.trim()
  if (!name) throw new Error('Firm name is required')
  const params = {
    name,
    website: input.website.trim(),
    notes: input.notes,
    phase: input.newLoginPerPhase ? 1 : 0,
    funded: input.newLoginOnFunded ? 1 : 0,
    cycle: input.newLoginPerFundedCycle ? 1 : 0
  }
  try {
    if (input.id) {
      db.prepare(
        `UPDATE firms SET name = @name, website = @website, notes = @notes, new_login_per_phase = @phase,
         new_login_on_funded = @funded, new_login_per_funded_cycle = @cycle WHERE id = @id`
      ).run({ ...params, id: input.id })
      return getFirm(db, input.id)
    }
    const info = db
      .prepare(
        `INSERT INTO firms (name, website, notes, new_login_per_phase, new_login_on_funded, new_login_per_funded_cycle)
         VALUES (@name, @website, @notes, @phase, @funded, @cycle)`
      )
      .run(params)
    return getFirm(db, Number(info.lastInsertRowid))
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw new Error(`A firm called "${name}" already exists`)
    throw e
  }
}

export function deleteFirm(db: DB, id: number): void {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM accounts WHERE firm_id = ?').get(id) as { n: number }
  if (n > 0) throw new Error(`This firm has ${n} account(s). Delete or move them first.`)
  db.prepare('DELETE FROM firms WHERE id = ?').run(id)
}
