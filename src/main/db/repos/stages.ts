import { accountTitle } from '@shared/status'
import { stageLabel } from '@shared/loginPolicy'
import type { FailReason, LoginHit, Stage, StageKind, StageResult, StageUpdate } from '@shared/types'
import type { DB } from '../connection'

interface StageRow {
  id: number
  account_id: number
  seq: number
  kind: StageKind
  number: number
  login: string
  server: string
  start_date: string | null
  end_date: string | null
  starting_balance: number | null
  ending_balance: number | null
  result: StageResult
  fail_reason: FailReason | null
  notes: string
}

function toStage(r: StageRow): Stage {
  return {
    id: r.id,
    accountId: r.account_id,
    seq: r.seq,
    kind: r.kind,
    number: r.number,
    login: r.login,
    server: r.server,
    startDate: r.start_date,
    endDate: r.end_date,
    startingBalance: r.starting_balance,
    endingBalance: r.ending_balance,
    result: r.result,
    failReason: r.fail_reason,
    notes: r.notes
  }
}

export function listStages(db: DB, accountId?: number): Stage[] {
  const rows =
    accountId === undefined
      ? db.prepare('SELECT * FROM stages ORDER BY account_id, seq').all()
      : db.prepare('SELECT * FROM stages WHERE account_id = ? ORDER BY seq').all(accountId)
  return (rows as StageRow[]).map(toStage)
}

export function getStage(db: DB, id: number): Stage {
  const row = db.prepare('SELECT * FROM stages WHERE id = ?').get(id) as StageRow | undefined
  if (!row) throw new Error(`Stage ${id} not found`)
  return toStage(row)
}

export function latestStage(db: DB, accountId: number): Stage | null {
  const row = db.prepare('SELECT * FROM stages WHERE account_id = ? ORDER BY seq DESC LIMIT 1').get(accountId) as
    | StageRow
    | undefined
  return row ? toStage(row) : null
}

export function insertStage(db: DB, s: Omit<Stage, 'id' | 'seq'>): number {
  const { next } = db
    .prepare('SELECT COALESCE(MAX(seq), 0) + 1 AS next FROM stages WHERE account_id = ?')
    .get(s.accountId) as { next: number }
  const info = db
    .prepare(
      `INSERT INTO stages (account_id, seq, kind, number, login, server, start_date, end_date, starting_balance,
         ending_balance, result, fail_reason, notes)
       VALUES (@accountId, @seq, @kind, @number, @login, @server, @startDate, @endDate, @startingBalance,
         @endingBalance, @result, @failReason, @notes)`
    )
    .run({ ...s, login: s.login.trim(), server: s.server.trim(), seq: next })
  return Number(info.lastInsertRowid)
}

export function updateStage(db: DB, s: StageUpdate): void {
  const info = db
    .prepare(
      `UPDATE stages SET login = @login, server = @server, start_date = @startDate, end_date = @endDate,
         starting_balance = @startingBalance, ending_balance = @endingBalance, result = @result,
         fail_reason = @failReason, notes = @notes
       WHERE id = @id`
    )
    .run({
      ...s,
      login: s.login.trim(),
      server: s.server.trim(),
      failReason: s.result === 'failed' || s.result === 'expired' ? s.failReason : null
    })
  if (info.changes === 0) throw new Error(`Stage ${s.id} not found`)
}

export function deleteStage(db: DB, id: number): void {
  db.prepare('DELETE FROM stages WHERE id = ?').run(id)
}

export function searchLogin(db: DB, query: string): LoginHit[] {
  const q = query.trim()
  if (!q) return []
  const rows = db
    .prepare(
      `SELECT s.id AS stage_id, s.account_id, s.login, s.kind, s.number, f.name AS firm_name,
              a.label, a.program_name, a.account_size, a.account_currency
       FROM stages s
       JOIN accounts a ON a.id = s.account_id
       JOIN firms f ON f.id = a.firm_id
       WHERE s.login LIKE ? ESCAPE '\\'
       ORDER BY (s.login = ?) DESC, a.purchase_date DESC, s.seq
       LIMIT 50`
    )
    .all(`%${q.replace(/[\\%_]/g, '\\$&')}%`, q) as {
    stage_id: number
    account_id: number
    login: string
    kind: StageKind
    number: number
    firm_name: string
    label: string
    program_name: string
    account_size: number
    account_currency: string
  }[]
  return rows.map((r) => ({
    accountId: r.account_id,
    stageId: r.stage_id,
    login: r.login,
    stageLabel: stageLabel(r),
    firmName: r.firm_name,
    accountLabel: accountTitle({
      label: r.label,
      programName: r.program_name,
      accountSize: r.account_size,
      accountCurrency: r.account_currency
    })
  }))
}
