// Domain types shared by the main process (database) and the renderer (UI).
// Dates are ISO strings 'YYYY-MM-DD'. Money is integer minor units (cents).

export type ChallengeType = 'instant' | '1_step' | '2_step' | '3_step'
export type StageKind = 'phase' | 'funded'
export type StageResult = 'in_progress' | 'passed' | 'failed' | 'expired' | 'cycle_closed'
export type FailReason =
  | 'daily_dd'
  | 'max_dd'
  | 'time_limit'
  | 'rule_violation'
  | 'consistency'
  | 'inactivity'
  | 'other'
export type TxType =
  | 'purchase'
  | 'reset'
  | 'retake'
  | 'addon'
  | 'activation_fee'
  | 'subscription'
  | 'fee_refund'
  | 'payout'
export type TxStatus = 'pending' | 'completed' | 'rejected'
export type FxSource = 'usd' | 'auto' | 'manual'
export type PayoutMethod = 'bank' | 'crypto' | 'rise' | 'deel' | 'wise' | 'paypal' | 'other'

/** Whether the firm issues a new trading login at each kind of transition. */
export interface LoginPolicy {
  newLoginPerPhase: boolean
  newLoginOnFunded: boolean
  newLoginPerFundedCycle: boolean
}

export interface Firm extends LoginPolicy {
  id: number
  name: string
  website: string
  notes: string
}
export type FirmInput = Omit<Firm, 'id'> & { id?: number }

export interface Account extends LoginPolicy {
  id: number
  firmId: number
  label: string
  programName: string
  challengeType: ChallengeType
  accountSize: number
  accountCurrency: string
  platform: string
  purchaseDate: string
  closed: boolean
  notes: string
}
export type AccountInput = Omit<Account, 'id'>

export interface Stage {
  id: number
  accountId: number
  seq: number
  kind: StageKind
  number: number
  login: string
  server: string
  startDate: string | null
  endDate: string | null
  startingBalance: number | null
  endingBalance: number | null
  result: StageResult
  failReason: FailReason | null
  notes: string
}
export type StageUpdate = Omit<Stage, 'accountId' | 'seq' | 'kind' | 'number'>

export interface Transaction {
  id: number
  accountId: number
  stageId: number | null
  type: TxType
  status: TxStatus
  /** Charge date for costs; received date for payouts and refunds (requested date while pending). */
  date: string
  amountMinor: number
  currency: string
  fxRateToUsd: number
  usdMinor: number
  fxSource: FxSource
  fxRateDate: string | null
  /** Pre-discount price, purchases only, in the same currency as amountMinor. */
  listPriceMinor: number | null
  discountCode: string
  /** Gross profit on the account (account currency), payouts only. */
  grossProfitMinor: number | null
  splitPct: number | null
  payoutMethod: PayoutMethod | null
  requestedDate: string | null
  notes: string
}
export type TxInput = Omit<Transaction, 'id'>

// ---- Composite inputs for workflows ----

export interface NewStageInput {
  login: string
  server: string
  startDate: string | null
  startingBalance: number | null
}

export interface CreateAccountInput {
  account: AccountInput
  firstStage: NewStageInput
  /** Purchase transaction; accountId is filled in by the main process. */
  purchase: Omit<TxInput, 'accountId' | 'stageId'> | null
}

export interface PassStageInput {
  stageId: number
  endDate: string
  endingBalance: number | null
  next: NewStageInput
}

export interface FailStageInput {
  stageId: number
  result: 'failed' | 'expired'
  failReason: FailReason
  endDate: string
  endingBalance: number | null
  notes: string
}

export interface RetryStageInput {
  stageId: number
  next: NewStageInput
  fee: Omit<TxInput, 'accountId' | 'stageId'> | null
}

export interface PayoutInput {
  accountId: number
  stageId: number | null
  payout: Omit<TxInput, 'accountId' | 'stageId'>
  refund: Omit<TxInput, 'accountId' | 'stageId'> | null
  /** When set, closes the current funded cycle and opens the next one. */
  newCycle: (NewStageInput & { endingBalance: number | null }) | null
}

// ---- Read models ----

export type StatusCode =
  | 'not_started'
  | 'in_phase'
  | 'awaiting_credentials'
  | 'funded'
  | 'failed_eval'
  | 'lost_funded'
  | 'closed'

export type StatusTone = 'neutral' | 'active' | 'good' | 'warn' | 'bad' | 'muted'

export interface DerivedStatus {
  code: StatusCode
  label: string
  tone: StatusTone
  currentStageId: number | null
  currentLogin: string
}

export interface AccountTotals {
  spentUsdMinor: number
  refundsUsdMinor: number
  payoutsUsdMinor: number
  pendingPayoutsUsdMinor: number
  netUsdMinor: number
}

export interface AccountSummary {
  account: Account
  firmName: string
  status: DerivedStatus
  logins: string[]
  totals: AccountTotals
}

export interface AccountDetail {
  account: Account
  firm: Firm
  stages: Stage[]
  transactions: Transaction[]
  status: DerivedStatus
  totals: AccountTotals
}

export interface TransactionRow extends Transaction {
  firmName: string
  accountLabel: string
}

export interface LoginHit {
  accountId: number
  stageId: number
  login: string
  stageLabel: string
  firmName: string
  accountLabel: string
}

export interface RateStat {
  attempts: number
  passed: number
  rate: number | null
}

export interface DashboardData {
  accountCount: number
  totals: AccountTotals & { roiPct: number | null }
  phaseRates: (RateStat & { phase: number; active: number })[]
  evalToFunded: RateStat
  fundedToPayout: RateStat
  monthly: { month: string; spent: number; received: number; net: number; cumulative: number }[]
  byFirm: {
    firmId: number
    firmName: string
    accounts: number
    funded: number
    spentUsdMinor: number
    receivedUsdMinor: number
    netUsdMinor: number
    evalPassRate: number | null
  }[]
  failReasons: { reason: FailReason; count: number }[]
  active: AccountSummary[]
}

export type FxResult =
  | { ok: true; rate: number; rateDate: string; source: 'usd' | 'auto' }
  | { ok: false; error: string }

export interface Settings {
  backupFolder: string
  autoBackupOnQuit: boolean
}

export interface AppInfo {
  version: string
  dbPath: string
}
