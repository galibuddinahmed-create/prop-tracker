import { describe, expect, it } from 'vitest'
import { PRESETS, firstStage, nextStage, presetIdFor } from '@shared/loginPolicy'
import type { ChallengeType, LoginPolicy } from '@shared/types'

const policy = (id: string): LoginPolicy => PRESETS.find((p) => p.id === id)!.policy
const acct = (id: string, challengeType: ChallengeType) => ({ ...policy(id), challengeType })

describe('nextStage', () => {
  it('walks a 2-step through both phases into funded and funded cycles', () => {
    const a = acct('new_every', '2_step')
    expect(nextStage(a, { kind: 'phase', number: 1, login: '111' })).toEqual({
      kind: 'phase', number: 2, transition: 'next_phase', needsNewLogin: true, prefillLogin: ''
    })
    expect(nextStage(a, { kind: 'phase', number: 2, login: '222' })).toMatchObject({
      kind: 'funded', number: 1, transition: 'to_funded', needsNewLogin: true
    })
    expect(nextStage(a, { kind: 'funded', number: 1, login: '333' })).toMatchObject({
      kind: 'funded', number: 2, transition: 'next_cycle', needsNewLogin: true, prefillLogin: ''
    })
  })

  it('keeps the login when the firm keeps it for everything', () => {
    const a = acct('same_all', '3_step')
    const p1 = nextStage(a, { kind: 'phase', number: 1, login: '555' })
    const p3 = nextStage(a, { kind: 'phase', number: 3, login: '555' })
    const cycle = nextStage(a, { kind: 'funded', number: 4, login: '555' })
    expect(p1).toMatchObject({ kind: 'phase', number: 2, needsNewLogin: false, prefillLogin: '555' })
    expect(p3).toMatchObject({ kind: 'funded', number: 1, needsNewLogin: false, prefillLogin: '555' })
    expect(cycle).toMatchObject({ kind: 'funded', number: 5, needsNewLogin: false, prefillLogin: '555' })
  })

  it('same login through evaluation, new login when funded, then kept across cycles', () => {
    const a = acct('same_eval_new_funded', '2_step')
    expect(nextStage(a, { kind: 'phase', number: 1, login: '9' })).toMatchObject({ needsNewLogin: false, prefillLogin: '9' })
    expect(nextStage(a, { kind: 'phase', number: 2, login: '9' })).toMatchObject({ kind: 'funded', needsNewLogin: true })
    expect(nextStage(a, { kind: 'funded', number: 1, login: '10' })).toMatchObject({ needsNewLogin: false, prefillLogin: '10' })
  })

  it('new login per phase but funded keeps one login', () => {
    const a = acct('new_phase_funded_same', '1_step')
    expect(nextStage(a, { kind: 'phase', number: 1, login: '1' })).toMatchObject({ kind: 'funded', needsNewLogin: true })
    expect(nextStage(a, { kind: 'funded', number: 2, login: '2' })).toMatchObject({ number: 3, needsNewLogin: false })
  })

  it('instant accounts start funded', () => {
    expect(firstStage('instant')).toEqual({ kind: 'funded', number: 1 })
    expect(firstStage('1_step')).toEqual({ kind: 'phase', number: 1 })
  })
})

describe('presetIdFor', () => {
  it('recognises presets and falls back to custom', () => {
    for (const p of PRESETS) expect(presetIdFor(p.policy)).toBe(p.id)
    expect(presetIdFor({ newLoginPerPhase: false, newLoginOnFunded: false, newLoginPerFundedCycle: true })).toBe('custom')
  })
})
