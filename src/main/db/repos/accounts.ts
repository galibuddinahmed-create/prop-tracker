import type { Account, AccountInput, ChallengeType } from '@shared/types'
import type { DB } from '../connection'

interface AccountRow {
  id: number
  firm_id: number
  label: string
  program_name: string
  challenge_type: ChallengeType
  account_size: number
  account_currency: string
  platform: string
  purchase_date: string
  closed: number
  notes: string
  new_login_per_phase: number
  new_login_on_funded: number
  new_login_per_funded_cycle: number
}

function toAccount(r: AccountRow): Account {
  return {
    id: r.id,
    firmId: r.firm_id,
    label: r.label,
    programName: r.program_name,
    challengeType: r.challenge_type,
    accountSize: r.account_size,
    accountCurrency: r.account_currency,
    platform: r.platform,
    purchaseDate: r.purchase_date,
    closed: !!r.closed,
    notes: r.notes,
    newLoginPerPhase: !!r.new_login_per_phase,
    newLoginOnFunded: !!r.new_login_on_funded,
    newLoginPerFundedCycle: !!r.new_login_per_funded_cycle
  }
}

function toParams(a: AccountInput) {
  return {
    firm_id: a.firmId,
    label: a.label.trim(),
    program_name: a.programName.trim(),
    challenge_type: a.challengeType,
    account_size: a.accountSize,
    account_currency: a.accountCurrency,
    platform: a.platform,
    purchase_date: a.purchaseDate,
    closed: a.closed ? 1 : 0,
    notes: a.notes,
    new_login_per_phase: a.newLoginPerPhase ? 1 : 0,
    new_login_on_funded: a.newLoginOnFunded ? 1 : 0,
    new_login_per_funded_cycle: a.newLoginPerFundedCycle ? 1 : 0
  }
}

export function listAccounts(db: DB): Account[] {
  return (db.prepare('SELECT * FROM accounts ORDER BY purchase_date DESC, id DESC').all() as AccountRow[]).map(
    toAccount
  )
}

export function getAccount(db: DB, id: number): Account {
  const row = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as AccountRow | undefined
  if (!row) throw new Error(`Account ${id} not found`)
  return toAccount(row)
}

export function insertAccount(db: DB, input: AccountInput): number {
  const p = toParams(input)
  const info = db
    .prepare(
      `INSERT INTO accounts (${Object.keys(p).join(', ')}) VALUES (${Object.keys(p)
        .map((k) => '@' + k)
        .join(', ')})`
    )
    .run(p)
  return Number(info.lastInsertRowid)
}

export function updateAccount(db: DB, id: number, input: AccountInput): void {
  const p = toParams(input)
  db.prepare(
    `UPDATE accounts SET ${Object.keys(p)
      .map((k) => `${k} = @${k}`)
      .join(', ')} WHERE id = @id`
  ).run({ ...p, id })
}

export function deleteAccount(db: DB, id: number): void {
  db.prepare('DELETE FROM accounts WHERE id = ?').run(id)
}
