// Multi-table operations. Each runs inside one SQLite transaction so a failure leaves no partial state.
import { isIsoDate } from '@shared/dates'
import { CHALLENGE_TYPES } from '@shared/labels'
import { firstStage, nextStage } from '@shared/loginPolicy'
import { computeDashboard, accountTotals, summarizeAccount } from '@shared/stats'
import { deriveStatus } from '@shared/status'
import type {
  AccountDetail,
  AccountInput,
  AccountSummary,
  CreateAccountInput,
  DashboardData,
  FailStageInput,
  NewStageInput,
  PassStageInput,
  PayoutInput,
  RetryStageInput,
  Stage,
  TxInput
} from '@shared/types'
import type { DB } from './connection'
import * as accounts from './repos/accounts'
import * as firms from './repos/firms'
import * as stages from './repos/stages'
import * as txs from './repos/transactions'

export function validateAccount(db: DB, a: AccountInput): void {
  firms.getFirm(db, a.firmId)
  if (!CHALLENGE_TYPES.some((c) => c.value === a.challengeType)) throw new Error('Pick a challenge type')
  if (!isIsoDate(a.purchaseDate)) throw new Error('Purchase date is required')
  if (!(a.accountSize >= 0)) throw new Error('Account size must be a positive number')
}

function validateTx(t: Pick<TxInput, 'date' | 'requestedDate'>): void {
  if (!isIsoDate(t.date)) throw new Error('Every money entry needs a valid date')
  if (t.requestedDate !== null && !isIsoDate(t.requestedDate)) throw new Error('Requested date is not a valid date')
}

/** The stage must be the account's latest one; earlier stages are history. */
function requireLatest(db: DB, stageId: number): Stage {
  const stage = stages.getStage(db, stageId)
  const latest = stages.latestStage(db, stage.accountId)
  if (!latest || latest.id !== stage.id) throw new Error('Only the latest stage of an account can be changed this way')
  return stage
}

function openStage(
  db: DB,
  accountId: number,
  at: { kind: Stage['kind']; number: number },
  input: NewStageInput,
  fallbackStart: string | null,
  fallbackBalance: number | null
): number {
  return stages.insertStage(db, {
    accountId,
    kind: at.kind,
    number: at.number,
    login: input.login,
    server: input.server,
    startDate: input.startDate ?? fallbackStart,
    endDate: null,
    startingBalance: input.startingBalance ?? fallbackBalance,
    endingBalance: null,
    result: 'in_progress',
    failReason: null,
    notes: ''
  })
}

export function createAccount(db: DB, input: CreateAccountInput): number {
  validateAccount(db, input.account)
  if (input.purchase) validateTx(input.purchase)
  return db.transaction(() => {
    const id = accounts.insertAccount(db, input.account)
    const stageId = openStage(
      db,
      id,
      firstStage(input.account.challengeType),
      input.firstStage,
      input.account.purchaseDate,
      input.account.accountSize || null
    )
    if (input.purchase) txs.insertTransaction(db, { ...input.purchase, accountId: id, stageId })
    return id
  })()
}

export function passStage(db: DB, input: PassStageInput): void {
  if (!isIsoDate(input.endDate)) throw new Error('Pick the date the stage ended')
  db.transaction(() => {
    const stage = requireLatest(db, input.stageId)
    if (stage.result !== 'in_progress') throw new Error('This stage is already closed')
    const account = accounts.getAccount(db, stage.accountId)
    const plan = nextStage(account, stage)
    stages.updateStage(db, {
      ...stage,
      result: stage.kind === 'funded' ? 'cycle_closed' : 'passed',
      endDate: input.endDate,
      endingBalance: input.endingBalance
    })
    openStage(db, account.id, plan, input.next, input.endDate, account.accountSize || null)
  })()
}

export function failStage(db: DB, input: FailStageInput): void {
  if (!isIsoDate(input.endDate)) throw new Error('Pick the date the stage ended')
  db.transaction(() => {
    const stage = requireLatest(db, input.stageId)
    if (stage.result !== 'in_progress') throw new Error('This stage is already closed')
    const note = input.notes.trim()
    stages.updateStage(db, {
      ...stage,
      result: input.result,
      failReason: input.failReason,
      endDate: input.endDate,
      endingBalance: input.endingBalance,
      notes: note ? (stage.notes ? `${stage.notes}\n${note}` : note) : stage.notes
    })
  })()
}

/** A new attempt at the same stage after a fail: a reset, a paid retake or a free retry. */
export function retryStage(db: DB, input: RetryStageInput): void {
  if (input.fee) validateTx(input.fee)
  db.transaction(() => {
    const stage = requireLatest(db, input.stageId)
    if (stage.result !== 'failed' && stage.result !== 'expired') throw new Error('Only a failed stage can be retried')
    const account = accounts.getAccount(db, stage.accountId)
    const stageId = openStage(db, account.id, stage, input.next, stage.endDate, account.accountSize || null)
    if (input.fee) txs.insertTransaction(db, { ...input.fee, accountId: account.id, stageId })
  })()
}

/** Deletes the latest stage and reopens the one before it if it had been passed (undo a pass). */
export function deleteStage(db: DB, id: number): void {
  db.transaction(() => {
    const stage = requireLatest(db, id)
    const all = stages.listStages(db, stage.accountId)
    if (all.length === 1) throw new Error('An account needs at least one stage. Delete the account instead.')
    stages.deleteStage(db, id)
    const prev = all[all.length - 2]
    if (prev.result === 'passed' || prev.result === 'cycle_closed') {
      stages.updateStage(db, { ...prev, result: 'in_progress', endDate: null })
    }
  })()
}

export function addPayout(db: DB, input: PayoutInput): void {
  validateTx(input.payout)
  if (input.refund) validateTx(input.refund)
  db.transaction(() => {
    const account = accounts.getAccount(db, input.accountId)
    txs.insertTransaction(db, { ...input.payout, type: 'payout', accountId: account.id, stageId: input.stageId })
    if (input.refund) {
      txs.insertTransaction(db, { ...input.refund, type: 'fee_refund', accountId: account.id, stageId: input.stageId })
    }
    if (input.newCycle) {
      const current = stages.latestStage(db, account.id)
      if (!current || current.kind !== 'funded' || current.result !== 'in_progress') {
        throw new Error('A new funded cycle can only follow a funded stage that is in progress')
      }
      const endDate = input.payout.requestedDate ?? input.payout.date
      stages.updateStage(db, {
        ...current,
        result: 'cycle_closed',
        endDate,
        endingBalance: input.newCycle.endingBalance
      })
      openStage(db, account.id, nextStage(account, current), input.newCycle, endDate, account.accountSize || null)
    }
  })()
}

export function getAccountDetail(db: DB, id: number): AccountDetail {
  const account = accounts.getAccount(db, id)
  const accountStages = stages.listStages(db, id)
  const transactions = txs.listTransactions(db, id)
  return {
    account,
    firm: firms.getFirm(db, account.firmId),
    stages: accountStages,
    transactions,
    status: deriveStatus(account, accountStages),
    totals: accountTotals(transactions)
  }
}

export function listAccountSummaries(db: DB): AccountSummary[] {
  const firmName = new Map(firms.listFirms(db).map((f) => [f.id, f.name]))
  const allStages = stages.listStages(db)
  const allTx = txs.listTransactions(db)
  return accounts
    .listAccounts(db)
    .map((a) =>
      summarizeAccount(
        a,
        firmName.get(a.firmId) ?? 'Unknown',
        allStages.filter((s) => s.accountId === a.id),
        allTx.filter((t) => t.accountId === a.id)
      )
    )
}

export function getDashboard(db: DB): DashboardData {
  return computeDashboard(
    firms.listFirms(db),
    accounts.listAccounts(db),
    stages.listStages(db),
    txs.listTransactions(db)
  )
}
