import { FAIL_REASON_LABEL } from './labels'
import { stageLabel } from './loginPolicy'
import { formatSize } from './money'
import type { Account, DerivedStatus, Stage } from './types'

/** Display name: the user's label, or program + size when no label was given. */
export function accountTitle(a: { label: string; programName: string; accountSize: number; accountCurrency: string }): string {
  return a.label.trim() || `${a.programName} ${formatSize(a.accountSize, a.accountCurrency)}`.trim()
}

export function sortStages(stages: Stage[]): Stage[] {
  return [...stages].sort((a, b) => a.seq - b.seq)
}

/** Most recent non-empty login on the account, scanning back from the latest stage. */
export function latestLogin(stages: Stage[]): string {
  const sorted = sortStages(stages)
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].login) return sorted[i].login
  }
  return ''
}

/** Distinct logins in the order they were first used. */
export function distinctLogins(stages: Stage[]): string[] {
  const seen: string[] = []
  for (const s of sortStages(stages)) if (s.login && !seen.includes(s.login)) seen.push(s.login)
  return seen
}

export function deriveStatus(account: Pick<Account, 'closed'>, stages: Stage[]): DerivedStatus {
  const sorted = sortStages(stages)
  const last = sorted[sorted.length - 1]
  const currentLogin = last?.login || latestLogin(sorted)
  const base = { currentStageId: last?.id ?? null, currentLogin }
  const reason = last?.failReason ? ` (${FAIL_REASON_LABEL[last.failReason]})` : ''

  if (account.closed) {
    const where = last ? ` · ${last.kind === 'funded' ? 'funded' : stageLabel(last)}` : ''
    return { ...base, code: 'closed', label: `Closed${where}`, tone: 'muted' }
  }
  if (!last) return { ...base, code: 'not_started', label: 'Not started', tone: 'neutral' }

  switch (last.result) {
    case 'in_progress':
      if (!last.login)
        return { ...base, code: 'awaiting_credentials', label: `${stageLabel(last)} · awaiting login`, tone: 'warn' }
      return last.kind === 'phase'
        ? { ...base, code: 'in_phase', label: stageLabel(last), tone: 'active' }
        : { ...base, code: 'funded', label: `Funded · cycle ${last.number}`, tone: 'good' }
    case 'passed':
      return { ...base, code: 'awaiting_credentials', label: `Passed ${stageLabel(last)}`, tone: 'warn' }
    case 'cycle_closed':
      return { ...base, code: 'funded', label: `Funded · cycle ${last.number} closed`, tone: 'good' }
    case 'failed':
    case 'expired': {
      const verb = last.result === 'expired' ? 'Expired' : 'Failed'
      return last.kind === 'phase'
        ? { ...base, code: 'failed_eval', label: `${verb} ${stageLabel(last)}${reason}`, tone: 'bad' }
        : { ...base, code: 'lost_funded', label: `Lost funded${reason}`, tone: 'bad' }
    }
  }
}

export const STATUS_FILTERS: { value: string; label: string; codes: string[] }[] = [
  { value: 'all', label: 'All statuses', codes: [] },
  { value: 'open', label: 'Open (evaluating or funded)', codes: ['in_phase', 'awaiting_credentials', 'funded', 'not_started'] },
  { value: 'evaluating', label: 'Evaluating', codes: ['in_phase', 'awaiting_credentials', 'not_started'] },
  { value: 'funded', label: 'Funded', codes: ['funded'] },
  { value: 'failed', label: 'Failed / lost', codes: ['failed_eval', 'lost_funded'] },
  { value: 'closed', label: 'Closed', codes: ['closed'] }
]
