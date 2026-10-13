import { monthKey } from './dates'
import { phaseCount } from './loginPolicy'
import { isCost } from './money'
import { deriveStatus, distinctLogins } from './status'
import type {
  Account,
  AccountSummary,
  AccountTotals,
  DashboardData,
  FailReason,
  Firm,
  RateStat,
  Stage,
  Transaction
} from './types'

export function accountTotals(txs: Transaction[]): AccountTotals {
  let spent = 0
  let refunds = 0
  let payouts = 0
  let pending = 0
  for (const tx of txs) {
    if (tx.status === 'rejected') continue
    if (isCost(tx.type)) spent += tx.usdMinor
    else if (tx.status === 'pending') pending += tx.usdMinor
    else if (tx.type === 'fee_refund') refunds += tx.usdMinor
    else payouts += tx.usdMinor
  }
  return {
    spentUsdMinor: spent,
    refundsUsdMinor: refunds,
    payoutsUsdMinor: payouts,
    pendingPayoutsUsdMinor: pending,
    netUsdMinor: refunds + payouts - spent
  }
}

export function summarizeAccount(
  account: Account,
  firmName: string,
  stages: Stage[],
  txs: Transaction[]
): AccountSummary {
  return {
    account,
    firmName,
    status: deriveStatus(account, stages),
    logins: distinctLogins(stages),
    totals: accountTotals(txs)
  }
}

function rate(attempts: number, passed: number): RateStat {
  return { attempts, passed, rate: attempts ? passed / attempts : null }
}

const DECIDED = new Set(['passed', 'failed', 'expired'])
const FAILED = new Set(['failed', 'expired'])

/** Evaluation outcome: 'funded' once any funded stage exists, 'failed' when the latest eval attempt failed. */
function evalOutcome(account: Account, stages: Stage[]): 'funded' | 'failed' | 'open' | 'n/a' {
  if (phaseCount(account.challengeType) === 0) return 'n/a'
  if (stages.some((s) => s.kind === 'funded')) return 'funded'
  const last = [...stages].sort((a, b) => a.seq - b.seq).pop()
  return last && FAILED.has(last.result) ? 'failed' : 'open'
}

function groupBy<T>(items: T[], key: (t: T) => number): Map<number, T[]> {
  const map = new Map<number, T[]>()
  for (const item of items) {
    const k = key(item)
    const list = map.get(k)
    if (list) list.push(item)
    else map.set(k, [item])
  }
  return map
}

function monthsBetween(first: string, last: string): string[] {
  const out: string[] = []
  let [y, m] = first.split('-').map(Number)
  const [ly, lm] = last.split('-').map(Number)
  while (y < ly || (y === ly && m <= lm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m++
    if (m > 12) {
      m = 1
      y++
    }
  }
  return out
}

const ACTIVE_ORDER: Record<string, number> = { funded: 0, in_phase: 1, awaiting_credentials: 2, not_started: 3 }

export function computeDashboard(
  firms: Firm[],
  accounts: Account[],
  stages: Stage[],
  txs: Transaction[]
): DashboardData {
  const firmName = new Map(firms.map((f) => [f.id, f.name]))
  const stagesBy = groupBy(stages, (s) => s.accountId)
  const txBy = groupBy(txs, (t) => t.accountId)

  const base = accountTotals(txs)
  const totals = {
    ...base,
    roiPct: base.spentUsdMinor ? (base.netUsdMinor / base.spentUsdMinor) * 100 : null
  }

  // Pass rate per phase number: decided attempts only; in-progress attempts reported as active.
  const phaseNumbers = [...new Set(stages.filter((s) => s.kind === 'phase').map((s) => s.number))].sort((a, b) => a - b)
  const phaseRates = phaseNumbers.map((phase) => {
    const ofPhase = stages.filter((s) => s.kind === 'phase' && s.number === phase)
    const decided = ofPhase.filter((s) => DECIDED.has(s.result))
    return {
      phase,
      ...rate(decided.length, decided.filter((s) => s.result === 'passed').length),
      active: ofPhase.filter((s) => s.result === 'in_progress').length
    }
  })

  let evalDecided = 0
  let evalFunded = 0
  let reachedFunded = 0
  let gotPaid = 0
  const failCounts = new Map<FailReason, number>()
  const firmRows = new Map<number, DashboardData['byFirm'][number] & { decided: number; evalFunded: number }>()

  for (const account of accounts) {
    const own = stagesBy.get(account.id) ?? []
    const ownTx = txBy.get(account.id) ?? []
    const outcome = evalOutcome(account, own)
    const isFunded = own.some((s) => s.kind === 'funded')
    if (outcome === 'funded' || outcome === 'failed') evalDecided++
    if (outcome === 'funded') evalFunded++
    if (isFunded) {
      reachedFunded++
      if (ownTx.some((t) => t.type === 'payout' && t.status === 'completed')) gotPaid++
    }

    const t = accountTotals(ownTx)
    const row = firmRows.get(account.firmId) ?? {
      firmId: account.firmId,
      firmName: firmName.get(account.firmId) ?? 'Unknown',
      accounts: 0,
      funded: 0,
      spentUsdMinor: 0,
      receivedUsdMinor: 0,
      netUsdMinor: 0,
      evalPassRate: null,
      decided: 0,
      evalFunded: 0
    }
    row.accounts++
    if (isFunded) row.funded++
    row.spentUsdMinor += t.spentUsdMinor
    row.receivedUsdMinor += t.payoutsUsdMinor + t.refundsUsdMinor
    row.netUsdMinor += t.netUsdMinor
    if (outcome === 'funded' || outcome === 'failed') row.decided++
    if (outcome === 'funded') row.evalFunded++
    firmRows.set(account.firmId, row)
  }

  for (const s of stages) {
    if (!FAILED.has(s.result)) continue
    const reason: FailReason = s.failReason ?? (s.result === 'expired' ? 'time_limit' : 'other')
    failCounts.set(reason, (failCounts.get(reason) ?? 0) + 1)
  }

  // Monthly cash flow: costs by charge date, completed inflows by received date.
  const flows = txs.filter((t) => t.status !== 'rejected' && (isCost(t.type) || t.status === 'completed'))
  const months = flows.map((t) => monthKey(t.date)).sort()
  const monthly: DashboardData['monthly'] = []
  if (months.length) {
    let cumulative = 0
    for (const month of monthsBetween(months[0], months[months.length - 1])) {
      const inMonth = flows.filter((t) => monthKey(t.date) === month)
      const spent = inMonth.filter((t) => isCost(t.type)).reduce((sum, t) => sum + t.usdMinor, 0)
      const received = inMonth.filter((t) => !isCost(t.type)).reduce((sum, t) => sum + t.usdMinor, 0)
      cumulative += received - spent
      monthly.push({ month, spent, received, net: received - spent, cumulative })
    }
  }

  const active = accounts
    .map((a) => summarizeAccount(a, firmName.get(a.firmId) ?? 'Unknown', stagesBy.get(a.id) ?? [], txBy.get(a.id) ?? []))
    .filter((s) => s.status.code in ACTIVE_ORDER)
    .sort(
      (a, b) =>
        ACTIVE_ORDER[a.status.code] - ACTIVE_ORDER[b.status.code] ||
        b.account.purchaseDate.localeCompare(a.account.purchaseDate)
    )

  return {
    accountCount: accounts.length,
    totals,
    phaseRates,
    evalToFunded: rate(evalDecided, evalFunded),
    fundedToPayout: rate(reachedFunded, gotPaid),
    monthly,
    byFirm: [...firmRows.values()]
      .map(({ decided, evalFunded, ...row }) => ({ ...row, evalPassRate: decided ? evalFunded / decided : null }))
      .sort((a, b) => b.netUsdMinor - a.netUsdMinor),
    failReasons: [...failCounts.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    active
  }
}
