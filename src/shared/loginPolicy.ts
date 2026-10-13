import { CHALLENGE_TYPES } from './labels'
import type { ChallengeType, LoginPolicy, Stage, StageKind } from './types'

export interface PolicyPreset {
  id: string
  label: string
  description: string
  policy: LoginPolicy
}

export const PRESETS: PolicyPreset[] = [
  {
    id: 'new_every',
    label: 'New login every phase & every funded cycle',
    description: 'Each phase gets a new account number, and so does every funded cycle after a payout or reset.',
    policy: { newLoginPerPhase: true, newLoginOnFunded: true, newLoginPerFundedCycle: true }
  },
  {
    id: 'new_phase_funded_same',
    label: 'New login every phase, funded keeps one login',
    description: 'A new account number for each phase and for funded, then the funded login stays across payouts.',
    policy: { newLoginPerPhase: true, newLoginOnFunded: true, newLoginPerFundedCycle: false }
  },
  {
    id: 'same_eval_new_funded',
    label: 'Same login through evaluation, new when funded',
    description: 'One account number for all evaluation phases, and a new one when you get funded.',
    policy: { newLoginPerPhase: false, newLoginOnFunded: true, newLoginPerFundedCycle: false }
  },
  {
    id: 'same_all',
    label: 'Same login for everything',
    description: 'The account number never changes from Phase 1 through funded.',
    policy: { newLoginPerPhase: false, newLoginOnFunded: false, newLoginPerFundedCycle: false }
  }
]

export const DEFAULT_POLICY: LoginPolicy = PRESETS[0].policy

export function presetIdFor(policy: LoginPolicy): string {
  const match = PRESETS.find(
    (p) =>
      p.policy.newLoginPerPhase === policy.newLoginPerPhase &&
      p.policy.newLoginOnFunded === policy.newLoginOnFunded &&
      p.policy.newLoginPerFundedCycle === policy.newLoginPerFundedCycle
  )
  return match ? match.id : 'custom'
}

export function pickPolicy(source: LoginPolicy): LoginPolicy {
  return {
    newLoginPerPhase: source.newLoginPerPhase,
    newLoginOnFunded: source.newLoginOnFunded,
    newLoginPerFundedCycle: source.newLoginPerFundedCycle
  }
}

export function phaseCount(type: ChallengeType): number {
  return CHALLENGE_TYPES.find((c) => c.value === type)?.phases ?? 0
}

export function firstStage(type: ChallengeType): { kind: StageKind; number: number } {
  return phaseCount(type) === 0 ? { kind: 'funded', number: 1 } : { kind: 'phase', number: 1 }
}

export function stageLabel(stage: { kind: StageKind; number: number }): string {
  return stage.kind === 'phase' ? `Phase ${stage.number}` : `Funded · cycle ${stage.number}`
}

export type Transition = 'next_phase' | 'to_funded' | 'next_cycle'

export interface NextStagePlan {
  kind: StageKind
  number: number
  transition: Transition
  /** True when the firm's policy says this transition comes with a new account number. */
  needsNewLogin: boolean
  /** Login to prefill: the current one when it carries over, empty when a new one is expected. */
  prefillLogin: string
}

/** Works out the stage that follows `current` when it is passed (or, for funded, when a cycle closes). */
export function nextStage(
  account: LoginPolicy & { challengeType: ChallengeType },
  current: Pick<Stage, 'kind' | 'number' | 'login'>
): NextStagePlan {
  let plan: Omit<NextStagePlan, 'prefillLogin'>
  if (current.kind === 'funded') {
    plan = {
      kind: 'funded',
      number: current.number + 1,
      transition: 'next_cycle',
      needsNewLogin: account.newLoginPerFundedCycle
    }
  } else if (current.number < phaseCount(account.challengeType)) {
    plan = {
      kind: 'phase',
      number: current.number + 1,
      transition: 'next_phase',
      needsNewLogin: account.newLoginPerPhase
    }
  } else {
    plan = { kind: 'funded', number: 1, transition: 'to_funded', needsNewLogin: account.newLoginOnFunded }
  }
  return { ...plan, prefillLogin: plan.needsNewLogin ? '' : current.login }
}

export function describePolicy(policy: LoginPolicy): string {
  const preset = PRESETS.find((p) => p.id === presetIdFor(policy))
  if (preset) return preset.label
  const parts = [
    policy.newLoginPerPhase ? 'new login per phase' : 'same login across phases',
    policy.newLoginOnFunded ? 'new login when funded' : 'same login when funded',
    policy.newLoginPerFundedCycle ? 'new login per funded cycle' : 'same funded login across cycles'
  ]
  return 'Custom: ' + parts.join(', ')
}
