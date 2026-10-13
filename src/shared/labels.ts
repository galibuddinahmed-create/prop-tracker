import type { ChallengeType, FailReason, PayoutMethod, StageResult, TxStatus, TxType } from './types'

export const CHALLENGE_TYPES: { value: ChallengeType; label: string; phases: number }[] = [
  { value: '1_step', label: '1-Step', phases: 1 },
  { value: '2_step', label: '2-Step', phases: 2 },
  { value: '3_step', label: '3-Step', phases: 3 },
  { value: 'instant', label: 'Instant funding', phases: 0 }
]

export const CHALLENGE_LABEL: Record<ChallengeType, string> = Object.fromEntries(
  CHALLENGE_TYPES.map((c) => [c.value, c.label])
) as Record<ChallengeType, string>

export const FAIL_REASONS: { value: FailReason; label: string }[] = [
  { value: 'max_dd', label: 'Max drawdown' },
  { value: 'daily_dd', label: 'Daily drawdown' },
  { value: 'time_limit', label: 'Time limit' },
  { value: 'rule_violation', label: 'Rule violation' },
  { value: 'consistency', label: 'Consistency rule' },
  { value: 'inactivity', label: 'Inactivity' },
  { value: 'other', label: 'Other' }
]

export const FAIL_REASON_LABEL = Object.fromEntries(FAIL_REASONS.map((r) => [r.value, r.label])) as Record<
  FailReason,
  string
>

export const STAGE_RESULT_LABEL: Record<StageResult, string> = {
  in_progress: 'In progress',
  passed: 'Passed',
  failed: 'Failed',
  expired: 'Expired',
  cycle_closed: 'Cycle closed'
}

export const COST_TYPES: TxType[] = ['purchase', 'reset', 'retake', 'addon', 'activation_fee', 'subscription']
export const INFLOW_TYPES: TxType[] = ['fee_refund', 'payout']

export const TX_TYPE_LABEL: Record<TxType, string> = {
  purchase: 'Challenge purchase',
  reset: 'Reset',
  retake: 'Retake / retry',
  addon: 'Add-on',
  activation_fee: 'Activation fee',
  subscription: 'Monthly fee',
  fee_refund: 'Fee refund',
  payout: 'Payout'
}

export const TX_STATUS_LABEL: Record<TxStatus, string> = {
  pending: 'Pending',
  completed: 'Completed',
  rejected: 'Rejected'
}

export const PAYOUT_METHODS: { value: PayoutMethod; label: string }[] = [
  { value: 'bank', label: 'Bank transfer' },
  { value: 'crypto', label: 'Crypto' },
  { value: 'rise', label: 'Rise' },
  { value: 'deel', label: 'Deel' },
  { value: 'wise', label: 'Wise' },
  { value: 'paypal', label: 'PayPal' },
  { value: 'other', label: 'Other' }
]

export const PLATFORMS = ['MT4', 'MT5', 'cTrader', 'DXtrade', 'Match-Trader', 'TradeLocker', 'Other']
