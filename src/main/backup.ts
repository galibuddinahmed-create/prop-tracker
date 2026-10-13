import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CHALLENGE_LABEL, FAIL_REASON_LABEL, STAGE_RESULT_LABEL, TX_STATUS_LABEL, TX_TYPE_LABEL } from '@shared/labels'
import { stageLabel } from '@shared/loginPolicy'
import { fromMinor, signedUsd } from '@shared/money'
import { accountTitle } from '@shared/status'
import type { DB } from './db/connection'
import * as firms from './db/repos/firms'
import * as stagesRepo from './db/repos/stages'
import * as txRepo from './db/repos/transactions'
import { listAccountSummaries } from './db/workflows'

const AUTO_PREFIX = 'prop-tracker-auto-'
const KEEP_AUTO_BACKUPS = 20

function stamp(): string {
  const d = new Date()
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

/** Copies the live database to `folder` using SQLite's online backup, so it is safe while the app is running. */
export async function backupTo(db: DB, folder: string, kind: 'manual' | 'auto' | 'pre-restore'): Promise<string> {
  mkdirSync(folder, { recursive: true })
  const prefix = kind === 'auto' ? AUTO_PREFIX : kind === 'pre-restore' ? 'prop-tracker-before-restore-' : 'prop-tracker-'
  const file = join(folder, `${prefix}${stamp()}.db`)
  await db.backup(file)
  if (kind === 'auto') pruneAutoBackups(folder)
  return file
}

/** Keeps the newest automatic backups only. Manual backups are never touched. */
function pruneAutoBackups(folder: string): void {
  const autos = readdirSync(folder)
    .filter((f) => f.startsWith(AUTO_PREFIX) && f.endsWith('.db'))
    .sort()
  for (const old of autos.slice(0, Math.max(0, autos.length - KEEP_AUTO_BACKUPS))) {
    rmSync(join(folder, old), { force: true })
  }
}

function csv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined): string => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  // BOM so Excel opens the file as UTF-8.
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

/** Writes accounts.csv, stages.csv and transactions.csv into a new timestamped folder. Returns the folder. */
export function exportCsv(db: DB, parent: string): string {
  const folder = join(parent, `prop-tracker-export-${stamp()}`)
  mkdirSync(folder, { recursive: true })

  const summaries = listAccountSummaries(db)
  const byId = new Map(summaries.map((s) => [s.account.id, s]))
  const firmName = new Map(firms.listFirms(db).map((f) => [f.id, f.name]))
  const usd = (minor: number): string => fromMinor(minor).toFixed(2)

  writeFileSync(
    join(folder, 'accounts.csv'),
    csv([
      ['account_id', 'firm', 'account', 'program', 'type', 'size', 'currency', 'platform', 'purchase_date', 'status',
        'logins', 'spent_usd', 'refunds_usd', 'payouts_usd', 'pending_usd', 'net_usd', 'notes'],
      ...summaries.map(({ account: a, firmName: f, status, logins, totals: t }) => [
        a.id, f, accountTitle(a), a.programName, CHALLENGE_LABEL[a.challengeType], a.accountSize, a.accountCurrency,
        a.platform, a.purchaseDate, status.label, logins.join(' > '), usd(t.spentUsdMinor), usd(t.refundsUsdMinor),
        usd(t.payoutsUsdMinor), usd(t.pendingPayoutsUsdMinor), usd(t.netUsdMinor), a.notes
      ])
    ])
  )

  writeFileSync(
    join(folder, 'stages.csv'),
    csv([
      ['account_id', 'firm', 'account', 'seq', 'stage', 'login', 'server', 'start_date', 'end_date',
        'starting_balance', 'ending_balance', 'result', 'fail_reason', 'notes'],
      ...stagesRepo.listStages(db).map((s) => {
        const a = byId.get(s.accountId)?.account
        return [
          s.accountId, a ? firmName.get(a.firmId) : '', a ? accountTitle(a) : '', s.seq, stageLabel(s), s.login,
          s.server, s.startDate, s.endDate, s.startingBalance, s.endingBalance, STAGE_RESULT_LABEL[s.result],
          s.failReason ? FAIL_REASON_LABEL[s.failReason] : '', s.notes
        ]
      })
    ])
  )

  writeFileSync(
    join(folder, 'transactions.csv'),
    csv([
      ['id', 'date', 'firm', 'account', 'type', 'status', 'amount', 'currency', 'rate_to_usd', 'usd_signed',
        'fx_source', 'fx_rate_date', 'list_price', 'discount_code', 'gross_profit', 'split_pct', 'payout_method',
        'requested_date', 'notes'],
      ...txRepo.listTransactions(db).map((t) => {
        const a = byId.get(t.accountId)?.account
        return [
          t.id, t.date, a ? firmName.get(a.firmId) : '', a ? accountTitle(a) : '', TX_TYPE_LABEL[t.type],
          TX_STATUS_LABEL[t.status], fromMinor(t.amountMinor).toFixed(2), t.currency, t.fxRateToUsd,
          usd(signedUsd(t)), t.fxSource, t.fxRateDate,
          t.listPriceMinor === null ? '' : fromMinor(t.listPriceMinor).toFixed(2), t.discountCode,
          t.grossProfitMinor === null ? '' : fromMinor(t.grossProfitMinor).toFixed(2), t.splitPct, t.payoutMethod,
          t.requestedDate, t.notes
        ]
      })
    ])
  )
  return folder
}
