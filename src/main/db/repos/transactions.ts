import { accountTitle } from '@shared/status'
import type { FxSource, PayoutMethod, Transaction, TransactionRow, TxInput, TxStatus, TxType } from '@shared/types'
import type { DB } from '../connection'

interface TxRow {
  id: number
  account_id: number
  stage_id: number | null
  type: TxType
  status: TxStatus
  date: string
  amount_minor: number
  currency: string
  fx_rate_to_usd: number
  usd_minor: number
  fx_source: FxSource
  fx_rate_date: string | null
  list_price_minor: number | null
  discount_code: string
  gross_profit_minor: number | null
  split_pct: number | null
  payout_method: PayoutMethod | null
  requested_date: string | null
  notes: string
}

function toTx(r: TxRow): Transaction {
  return {
    id: r.id,
    accountId: r.account_id,
    stageId: r.stage_id,
    type: r.type,
    status: r.status,
    date: r.date,
    amountMinor: r.amount_minor,
    currency: r.currency,
    fxRateToUsd: r.fx_rate_to_usd,
    usdMinor: r.usd_minor,
    fxSource: r.fx_source,
    fxRateDate: r.fx_rate_date,
    listPriceMinor: r.list_price_minor,
    discountCode: r.discount_code,
    grossProfitMinor: r.gross_profit_minor,
    splitPct: r.split_pct,
    payoutMethod: r.payout_method,
    requestedDate: r.requested_date,
    notes: r.notes
  }
}

function toParams(t: TxInput) {
  if (!Number.isInteger(t.amountMinor) || !Number.isInteger(t.usdMinor)) throw new Error('Amounts must be whole cents')
  if (t.amountMinor < 0 || t.usdMinor < 0) throw new Error('Enter amounts as positive numbers')
  if (!(t.fxRateToUsd > 0) && t.amountMinor > 0) throw new Error('Exchange rate must be greater than zero')
  return {
    account_id: t.accountId,
    stage_id: t.stageId,
    type: t.type,
    status: t.status,
    date: t.date,
    amount_minor: t.amountMinor,
    currency: t.currency.trim().toUpperCase(),
    fx_rate_to_usd: t.fxRateToUsd,
    usd_minor: t.usdMinor,
    fx_source: t.fxSource,
    fx_rate_date: t.fxRateDate,
    list_price_minor: t.listPriceMinor,
    discount_code: t.discountCode.trim(),
    gross_profit_minor: t.grossProfitMinor,
    split_pct: t.splitPct,
    payout_method: t.payoutMethod,
    requested_date: t.requestedDate,
    notes: t.notes
  }
}

export function listTransactions(db: DB, accountId?: number): Transaction[] {
  const rows =
    accountId === undefined
      ? db.prepare('SELECT * FROM transactions ORDER BY date, id').all()
      : db.prepare('SELECT * FROM transactions WHERE account_id = ? ORDER BY date, id').all(accountId)
  return (rows as TxRow[]).map(toTx)
}

export function listTransactionRows(db: DB, types: TxType[]): TransactionRow[] {
  const rows = db
    .prepare(
      `SELECT t.*, f.name AS firm_name, a.label, a.program_name, a.account_size, a.account_currency
       FROM transactions t
       JOIN accounts a ON a.id = t.account_id
       JOIN firms f ON f.id = a.firm_id
       WHERE t.type IN (SELECT value FROM json_each(?))
       ORDER BY t.date DESC, t.id DESC`
    )
    .all(JSON.stringify(types)) as (TxRow & {
    firm_name: string
    label: string
    program_name: string
    account_size: number
    account_currency: string
  })[]
  return rows.map((r) => ({
    ...toTx(r),
    firmName: r.firm_name,
    accountLabel: accountTitle({
      label: r.label,
      programName: r.program_name,
      accountSize: r.account_size,
      accountCurrency: r.account_currency
    })
  }))
}

export function insertTransaction(db: DB, t: TxInput): number {
  const p = toParams(t)
  const cols = Object.keys(p)
  const info = db
    .prepare(`INSERT INTO transactions (${cols.join(', ')}) VALUES (${cols.map((c) => '@' + c).join(', ')})`)
    .run(p)
  return Number(info.lastInsertRowid)
}

export function updateTransaction(db: DB, id: number, t: TxInput): void {
  const p = toParams(t)
  const info = db
    .prepare(
      `UPDATE transactions SET ${Object.keys(p)
        .map((c) => `${c} = @${c}`)
        .join(', ')} WHERE id = @id`
    )
    .run({ ...p, id })
  if (info.changes === 0) throw new Error(`Transaction ${id} not found`)
}

export function deleteTransaction(db: DB, id: number): void {
  db.prepare('DELETE FROM transactions WHERE id = ?').run(id)
}
