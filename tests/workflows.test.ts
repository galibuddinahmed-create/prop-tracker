import { beforeEach, describe, expect, it } from 'vitest'
import { PRESETS } from '@shared/loginPolicy'
import type { AccountInput, TxInput } from '@shared/types'
import { openDatabase, type DB } from '../src/main/db/connection'
import * as firms from '../src/main/db/repos/firms'
import * as stages from '../src/main/db/repos/stages'
import * as flows from '../src/main/db/workflows'
import { getUsdRate } from '../src/main/fx'

let db: DB

const policy = (id: string) => PRESETS.find((p) => p.id === id)!.policy

function money(
  type: TxInput['type'],
  amountMinor: number,
  currency = 'USD',
  rate = 1,
  extra: Partial<TxInput> = {}
): Omit<TxInput, 'accountId' | 'stageId'> {
  return {
    type,
    status: 'completed',
    date: '2026-03-02',
    amountMinor,
    currency,
    fxRateToUsd: rate,
    usdMinor: Math.round(amountMinor * rate),
    fxSource: currency === 'USD' ? 'usd' : 'manual',
    fxRateDate: '2026-03-02',
    listPriceMinor: null,
    discountCode: '',
    grossProfitMinor: null,
    splitPct: null,
    payoutMethod: null,
    requestedDate: null,
    notes: '',
    ...extra
  }
}

function account(firmId: number, presetId: string, challengeType: AccountInput['challengeType'] = '2_step'): AccountInput {
  return {
    firmId,
    label: '',
    programName: 'Classic',
    challengeType,
    accountSize: 100000,
    accountCurrency: 'USD',
    platform: 'MT5',
    purchaseDate: '2026-03-02',
    closed: false,
    notes: '',
    ...policy(presetId)
  }
}

const stage = (login: string, startDate: string | null = null) => ({ login, server: 'Srv-1', startDate, startingBalance: null })

beforeEach(() => {
  db = openDatabase(':memory:')
})

describe('account journey', () => {
  it('tracks a new-login-every-phase firm from purchase to second funded cycle', () => {
    const firm = firms.saveFirm(db, { name: 'Firm A', website: '', notes: '', ...policy('new_every') })
    const id = flows.createAccount(db, {
      account: account(firm.id, 'new_every'),
      firstStage: stage('1001'),
      purchase: money('purchase', 54000, 'EUR', 1.1561, { listPriceMinor: 60000, discountCode: 'SAVE10' })
    })

    let detail = flows.getAccountDetail(db, id)
    expect(detail.status).toMatchObject({ code: 'in_phase', label: 'Phase 1', currentLogin: '1001' })
    expect(detail.stages[0]).toMatchObject({ startDate: '2026-03-02', startingBalance: 100000 })
    expect(detail.totals.spentUsdMinor).toBe(62429)

    flows.passStage(db, { stageId: detail.stages[0].id, endDate: '2026-03-10', endingBalance: 110000, next: stage('1002') })
    detail = flows.getAccountDetail(db, id)
    flows.passStage(db, { stageId: detail.stages[1].id, endDate: '2026-03-20', endingBalance: 105000, next: stage('') })
    detail = flows.getAccountDetail(db, id)
    expect(detail.status.code).toBe('awaiting_credentials')

    const funded = detail.stages[2]
    stages.updateStage(db, { ...funded, login: '2001' })
    flows.addPayout(db, {
      accountId: id,
      stageId: funded.id,
      payout: money('payout', 80000, 'USDT', 1, { grossProfitMinor: 100000, splitPct: 80, payoutMethod: 'crypto', date: '2026-04-15' }),
      refund: money('fee_refund', 54000, 'EUR', 1.1561, { date: '2026-04-15' }),
      newCycle: { ...stage('2002'), endingBalance: 110000 }
    })

    detail = flows.getAccountDetail(db, id)
    expect(detail.stages.map((s) => [s.kind, s.number, s.login, s.result])).toEqual([
      ['phase', 1, '1001', 'passed'],
      ['phase', 2, '1002', 'passed'],
      ['funded', 1, '2001', 'cycle_closed'],
      ['funded', 2, '2002', 'in_progress']
    ])
    expect(detail.status).toMatchObject({ code: 'funded', label: 'Funded · cycle 2' })
    expect(detail.totals).toEqual({
      spentUsdMinor: 62429,
      refundsUsdMinor: 62429,
      payoutsUsdMinor: 80000,
      pendingPayoutsUsdMinor: 0,
      netUsdMinor: 80000
    })

    // Any historical login finds the account.
    expect(stages.searchLogin(db, '1001')).toMatchObject([{ accountId: id, stageLabel: 'Phase 1', firmName: 'Firm A' }])
    expect(stages.searchLogin(db, '200').map((h) => h.login)).toEqual(['2001', '2002'])
  })

  it('handles fail, paid retry and undoing a pass', () => {
    const firm = firms.saveFirm(db, { name: 'Firm B', website: '', notes: '', ...policy('same_all') })
    const id = flows.createAccount(db, { account: account(firm.id, 'same_all'), firstStage: stage('777'), purchase: money('purchase', 10000) })
    let d = flows.getAccountDetail(db, id)

    flows.failStage(db, { stageId: d.stages[0].id, result: 'failed', failReason: 'daily_dd', endDate: '2026-03-05', endingBalance: 95000, notes: 'news spike' })
    d = flows.getAccountDetail(db, id)
    expect(d.status).toMatchObject({ code: 'failed_eval', label: 'Failed Phase 1 (Daily drawdown)' })
    expect(() => flows.passStage(db, { stageId: d.stages[0].id, endDate: '2026-03-06', endingBalance: null, next: stage('777') })).toThrow(/already closed/)

    flows.retryStage(db, { stageId: d.stages[0].id, next: stage('777', '2026-03-06'), fee: money('reset', 5000, 'USD', 1, { date: '2026-03-06' }) })
    d = flows.getAccountDetail(db, id)
    expect(d.stages).toHaveLength(2)
    expect(d.stages[1]).toMatchObject({ kind: 'phase', number: 1, result: 'in_progress', startDate: '2026-03-06' })
    expect(d.totals.spentUsdMinor).toBe(15000)

    flows.passStage(db, { stageId: d.stages[1].id, endDate: '2026-03-12', endingBalance: null, next: stage('777') })
    d = flows.getAccountDetail(db, id)
    expect(() => flows.failStage(db, { stageId: d.stages[1].id, result: 'failed', failReason: 'other', endDate: '2026-03-12', endingBalance: null, notes: '' })).toThrow(/latest stage/)

    flows.deleteStage(db, d.stages[2].id)
    d = flows.getAccountDetail(db, id)
    expect(d.stages).toHaveLength(2)
    expect(d.stages[1]).toMatchObject({ result: 'in_progress', endDate: null })
    expect(() => flows.deleteStage(db, d.stages[1].id)).not.toThrow()
    d = flows.getAccountDetail(db, id)
    expect(() => flows.deleteStage(db, d.stages[0].id)).toThrow(/at least one stage/)
  })

  it('rejects a new funded cycle when the account is still evaluating', () => {
    const firm = firms.saveFirm(db, { name: 'Firm C', website: '', notes: '', ...policy('new_every') })
    const id = flows.createAccount(db, { account: account(firm.id, 'new_every'), firstStage: stage('1'), purchase: null })
    expect(() =>
      flows.addPayout(db, { accountId: id, stageId: null, payout: money('payout', 100), refund: null, newCycle: { ...stage('2'), endingBalance: null } })
    ).toThrow(/funded stage/)
    // The whole payout is rolled back, not just the cycle change.
    expect(flows.getAccountDetail(db, id).transactions).toHaveLength(0)
  })

  it('refuses to delete a firm that still has accounts, and rejects duplicate names', () => {
    const firm = firms.saveFirm(db, { name: 'Firm D', website: '', notes: '', ...policy('same_all') })
    flows.createAccount(db, { account: account(firm.id, 'same_all'), firstStage: stage('1'), purchase: null })
    expect(() => firms.deleteFirm(db, firm.id)).toThrow(/1 account/)
    expect(() => firms.saveFirm(db, { name: 'firm d', website: '', notes: '', ...policy('same_all') })).toThrow(/already exists/)
  })
})

describe('dashboard', () => {
  it('computes pass rates, conversion and cash flow', () => {
    const firm = firms.saveFirm(db, { name: 'Firm E', website: '', notes: '', ...policy('same_all') })
    const make = () =>
      flows.createAccount(db, { account: account(firm.id, 'same_all'), firstStage: stage('x'), purchase: money('purchase', 10000) })
    const first = (id: number) => flows.getAccountDetail(db, id).stages.at(-1)!

    // a: passes both phases and gets paid. b: fails phase 2. c: fails phase 1. d: still in phase 1.
    const a = make()
    flows.passStage(db, { stageId: first(a).id, endDate: '2026-03-05', endingBalance: null, next: stage('x') })
    flows.passStage(db, { stageId: first(a).id, endDate: '2026-03-09', endingBalance: null, next: stage('x') })
    flows.addPayout(db, { accountId: a, stageId: first(a).id, payout: money('payout', 50000, 'USD', 1, { date: '2026-04-20' }), refund: null, newCycle: null })
    const b = make()
    flows.passStage(db, { stageId: first(b).id, endDate: '2026-03-05', endingBalance: null, next: stage('x') })
    flows.failStage(db, { stageId: first(b).id, result: 'failed', failReason: 'max_dd', endDate: '2026-03-08', endingBalance: null, notes: '' })
    const c = make()
    flows.failStage(db, { stageId: first(c).id, result: 'expired', failReason: 'time_limit', endDate: '2026-03-30', endingBalance: null, notes: '' })
    make()

    const dash = flows.getDashboard(db)
    expect(dash.accountCount).toBe(4)
    expect(dash.phaseRates).toEqual([
      { phase: 1, attempts: 3, passed: 2, rate: 2 / 3, active: 1 },
      { phase: 2, attempts: 2, passed: 1, rate: 0.5, active: 0 }
    ])
    expect(dash.evalToFunded).toEqual({ attempts: 3, passed: 1, rate: 1 / 3 })
    expect(dash.fundedToPayout).toEqual({ attempts: 1, passed: 1, rate: 1 })
    expect(dash.totals).toMatchObject({ spentUsdMinor: 40000, payoutsUsdMinor: 50000, netUsdMinor: 10000, roiPct: 25 })
    expect(dash.monthly).toEqual([
      { month: '2026-03', spent: 40000, received: 0, net: -40000, cumulative: -40000 },
      { month: '2026-04', spent: 0, received: 50000, net: 50000, cumulative: 10000 }
    ])
    expect(dash.failReasons).toEqual([
      { reason: 'max_dd', count: 1 },
      { reason: 'time_limit', count: 1 }
    ])
    expect(dash.byFirm[0]).toMatchObject({ accounts: 4, funded: 1, evalPassRate: 1 / 3, netUsdMinor: 10000 })
    expect(dash.active.map((s) => s.status.code)).toEqual(['funded', 'in_phase'])
  })
})

describe('fx', () => {
  const okFetch = (calls: string[]) => async (url: string) => {
    calls.push(url)
    return { ok: true, status: 200, json: async () => ({ amount: 1, base: 'EUR', date: '2026-03-06', rates: { USD: 1.1561 } }) }
  }

  it('fetches once, then serves past dates from the cache', async () => {
    const calls: string[] = []
    const first = await getUsdRate(db, 'eur', '2026-03-07', okFetch(calls))
    const second = await getUsdRate(db, 'EUR', '2026-03-07', okFetch(calls))
    expect(first).toEqual({ ok: true, rate: 1.1561, rateDate: '2026-03-06', source: 'auto' })
    expect(second).toEqual(first)
    expect(calls).toEqual(['https://api.frankfurter.dev/v1/2026-03-07?base=EUR&symbols=USD'])
  })

  it('treats USD stablecoins as 1:1 and reports unsupported currencies', async () => {
    expect(await getUsdRate(db, 'USDT', '2026-03-07')).toMatchObject({ ok: true, rate: 1, source: 'usd' })
    const notFound = async () => ({ ok: false, status: 404, json: async () => ({}) })
    expect(await getUsdRate(db, 'AED', '2026-03-07', notFound)).toMatchObject({ ok: false, error: expect.stringMatching(/No ECB rate for AED/) })
    const offline = async () => {
      throw new Error('ENOTFOUND')
    }
    expect(await getUsdRate(db, 'GBP', '2026-03-07', offline)).toMatchObject({ ok: false, error: expect.stringMatching(/reach/) })
  })
})
