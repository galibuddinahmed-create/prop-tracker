import { useState } from 'react'
import { today } from '@shared/dates'
import { FAIL_REASONS, STAGE_RESULT_LABEL } from '@shared/labels'
import { nextStage, stageLabel } from '@shared/loginPolicy'
import type { AccountDetail, FailReason, Stage, StageResult, TxType } from '@shared/types'
import { api, useSubmit } from '../lib/api'
import { optionalNumber, txExtras } from '../lib/forms'
import { MoneyInput, emptyMoney, moneyToTx, type MoneyValue } from './MoneyInput'
import { Checkbox, Field, FormFooter, Input, Modal, Select, Textarea, cx } from './ui'

function PolicyNote({ needsNew, firmName, login }: { needsNew: boolean; firmName: string; login: string }) {
  return (
    <div
      className={cx(
        'rounded-lg border px-3 py-2 text-sm',
        needsNew ? 'border-amber-500/30 bg-amber-500/10 text-amber-200' : 'border-zinc-700 bg-zinc-800/50 text-zinc-300'
      )}
    >
      {needsNew ? (
        <>
          {firmName} issues a <b>new account number</b> for this step. Enter it below, or leave it blank until the
          credentials arrive.
        </>
      ) : (
        <>
          The account number carries over{login ? <> (<span className="font-mono">{login}</span>)</> : null}. Change it if
          the firm issued a new one anyway.
        </>
      )}
    </div>
  )
}

/** Mark a phase passed (or close a funded cycle) and open the next stage. */
export function PassStageModal({
  detail,
  stage,
  onClose,
  onDone
}: {
  detail: AccountDetail
  stage: Stage
  onClose: () => void
  onDone: () => void
}) {
  const plan = nextStage(detail.account, stage)
  const [endDate, setEndDate] = useState(today())
  const [endingBalance, setEndingBalance] = useState('')
  const [login, setLogin] = useState(plan.prefillLogin)
  const [server, setServer] = useState(stage.server)
  const [startDate, setStartDate] = useState<string | null>(null)
  const [startingBalance, setStartingBalance] = useState(String(detail.account.accountSize))
  const { busy, error, run } = useSubmit()
  const isCycle = stage.kind === 'funded'

  const submit = (): Promise<void> =>
    run(async () => {
      await api.passStage({
        stageId: stage.id,
        endDate,
        endingBalance: optionalNumber(endingBalance, 'Ending balance'),
        next: {
          login,
          server,
          startDate: startDate ?? endDate,
          startingBalance: optionalNumber(startingBalance, 'Starting balance')
        }
      })
      onDone()
    })

  return (
    <Modal
      title={isCycle ? `Close funded cycle ${stage.number}` : `Passed ${stageLabel(stage)}`}
      subtitle={`Next up: ${stageLabel(plan)}`}
      onClose={onClose}
      footer={<FormFooter error={error} busy={busy} onCancel={onClose} onSubmit={submit} variant="success" submitLabel={isCycle ? 'Close cycle' : 'Mark passed'} />}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label={isCycle ? 'Cycle ended on' : 'Passed on'}>
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
        <Field label="Ending balance (optional)">
          <Input className="num" inputMode="decimal" value={endingBalance} onChange={(e) => setEndingBalance(e.target.value)} />
        </Field>
      </div>
      <PolicyNote needsNew={plan.needsNewLogin} firmName={detail.firm.name} login={stage.login} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={`${stageLabel(plan)} login`}>
          <Input className="font-mono" value={login} onChange={(e) => setLogin(e.target.value)} placeholder="Account number" autoFocus />
        </Field>
        <Field label="Server">
          <Input value={server} onChange={(e) => setServer(e.target.value)} />
        </Field>
        <Field label="Starts on">
          <Input type="date" value={startDate ?? endDate} onChange={(e) => setStartDate(e.target.value)} />
        </Field>
        <Field label="Starting balance">
          <Input className="num" inputMode="decimal" value={startingBalance} onChange={(e) => setStartingBalance(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

export function FailStageModal({
  stage,
  onClose,
  onDone
}: {
  stage: Stage
  onClose: () => void
  onDone: () => void
}) {
  const [result, setResult] = useState<'failed' | 'expired'>('failed')
  const [failReason, setFailReason] = useState<FailReason>('max_dd')
  const [endDate, setEndDate] = useState(today())
  const [endingBalance, setEndingBalance] = useState('')
  const [notes, setNotes] = useState('')
  const { busy, error, run } = useSubmit()

  const submit = (): Promise<void> =>
    run(async () => {
      await api.failStage({
        stageId: stage.id,
        result,
        failReason,
        endDate,
        endingBalance: optionalNumber(endingBalance, 'Ending balance'),
        notes
      })
      onDone()
    })

  return (
    <Modal
      title={stage.kind === 'funded' ? 'Funded account lost' : `${stageLabel(stage)} failed`}
      onClose={onClose}
      footer={<FormFooter error={error} busy={busy} onCancel={onClose} onSubmit={submit} variant="danger" submitLabel="Record" />}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Outcome">
          <Select
            value={result}
            onChange={(e) => {
              const r = e.target.value as 'failed' | 'expired'
              setResult(r)
              if (r === 'expired') setFailReason('time_limit')
            }}
          >
            <option value="failed">Breached / failed</option>
            <option value="expired">Expired</option>
          </Select>
        </Field>
        <Field label="Reason">
          <Select value={failReason} onChange={(e) => setFailReason(e.target.value as FailReason)}>
            {FAIL_REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Date">
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
        <Field label="Ending balance (optional)">
          <Input className="num" inputMode="decimal" value={endingBalance} onChange={(e) => setEndingBalance(e.target.value)} />
        </Field>
      </div>
      <Field label="What happened (optional)">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Lessons for next time…" />
      </Field>
    </Modal>
  )
}

/** Start a new attempt at the same stage: a reset, a paid retake or a free retry. */
export function RetryStageModal({
  detail,
  stage,
  onClose,
  onDone
}: {
  detail: AccountDetail
  stage: Stage
  onClose: () => void
  onDone: () => void
}) {
  const purchase = detail.transactions.find((t) => t.type === 'purchase')
  const [login, setLogin] = useState(stage.login)
  const [server, setServer] = useState(stage.server)
  const [startDate, setStartDate] = useState(today())
  const [hasFee, setHasFee] = useState(true)
  const [feeType, setFeeType] = useState<TxType>('reset')
  const [fee, setFee] = useState<MoneyValue>(emptyMoney(purchase?.currency ?? 'USD'))
  const { busy, error, run } = useSubmit()

  const submit = (): Promise<void> =>
    run(async () => {
      let feeTx = null
      if (hasFee) {
        const m = moneyToTx(fee, 'Fee')
        if (typeof m === 'string') throw new Error(m)
        feeTx = { ...txExtras(feeType, startDate), ...m }
      }
      await api.retryStage({
        stageId: stage.id,
        next: { login, server, startDate, startingBalance: detail.account.accountSize || null },
        fee: feeTx
      })
      onDone()
    })

  return (
    <Modal
      title={`New attempt at ${stageLabel(stage)}`}
      subtitle="Use this for a reset, a paid retake or a free retry on the same purchase."
      onClose={onClose}
      footer={<FormFooter error={error} busy={busy} onCancel={onClose} onSubmit={submit} submitLabel="Start attempt" />}
    >
      <div className="grid grid-cols-3 gap-3">
        <Field label="Login" hint="Resets often keep it; retakes often get a new one">
          <Input className="font-mono" value={login} onChange={(e) => setLogin(e.target.value)} />
        </Field>
        <Field label="Server">
          <Input value={server} onChange={(e) => setServer(e.target.value)} />
        </Field>
        <Field label="Starts on">
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </Field>
      </div>
      <Checkbox checked={hasFee} onChange={setHasFee} label="I paid for this attempt" />
      {hasFee && (
        <>
          <Field label="Fee type" className="w-56">
            <Select value={feeType} onChange={(e) => setFeeType(e.target.value as TxType)}>
              <option value="reset">Reset</option>
              <option value="retake">Retake / retry</option>
            </Select>
          </Field>
          <MoneyInput label="Fee paid" value={fee} onChange={setFee} date={startDate} />
        </>
      )}
    </Modal>
  )
}

const RESULTS: StageResult[] = ['in_progress', 'passed', 'failed', 'expired', 'cycle_closed']

/** Correct any detail of a stage, including its login, after the fact. */
export function StageEditModal({ stage, onClose, onDone }: { stage: Stage; onClose: () => void; onDone: () => void }) {
  const [login, setLogin] = useState(stage.login)
  const [server, setServer] = useState(stage.server)
  const [startDate, setStartDate] = useState(stage.startDate ?? '')
  const [endDate, setEndDate] = useState(stage.endDate ?? '')
  const [startingBalance, setStartingBalance] = useState(stage.startingBalance?.toString() ?? '')
  const [endingBalance, setEndingBalance] = useState(stage.endingBalance?.toString() ?? '')
  const [result, setResult] = useState<StageResult>(stage.result)
  const [failReason, setFailReason] = useState<FailReason>(stage.failReason ?? 'max_dd')
  const [notes, setNotes] = useState(stage.notes)
  const { busy, error, run } = useSubmit()
  const failed = result === 'failed' || result === 'expired'

  const submit = (): Promise<void> =>
    run(async () => {
      await api.updateStage({
        id: stage.id,
        login,
        server,
        startDate: startDate || null,
        endDate: endDate || null,
        startingBalance: optionalNumber(startingBalance, 'Starting balance'),
        endingBalance: optionalNumber(endingBalance, 'Ending balance'),
        result,
        failReason: failed ? failReason : null,
        notes
      })
      onDone()
    })

  return (
    <Modal
      title={`Edit ${stageLabel(stage)}`}
      onClose={onClose}
      footer={<FormFooter error={error} busy={busy} onCancel={onClose} onSubmit={submit} />}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Login / account number">
          <Input className="font-mono" value={login} onChange={(e) => setLogin(e.target.value)} autoFocus />
        </Field>
        <Field label="Server">
          <Input value={server} onChange={(e) => setServer(e.target.value)} />
        </Field>
        <Field label="Start date">
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </Field>
        <Field label="End date">
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
        <Field label="Starting balance">
          <Input className="num" inputMode="decimal" value={startingBalance} onChange={(e) => setStartingBalance(e.target.value)} />
        </Field>
        <Field label="Ending balance">
          <Input className="num" inputMode="decimal" value={endingBalance} onChange={(e) => setEndingBalance(e.target.value)} />
        </Field>
        <Field label="Result">
          <Select value={result} onChange={(e) => setResult(e.target.value as StageResult)}>
            {RESULTS.filter((r) => r !== 'cycle_closed' || stage.kind === 'funded').map((r) => (
              <option key={r} value={r}>
                {STAGE_RESULT_LABEL[r]}
              </option>
            ))}
          </Select>
        </Field>
        {failed && (
          <Field label="Reason">
            <Select value={failReason} onChange={(e) => setFailReason(e.target.value as FailReason)}>
              {FAIL_REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>
      <Field label="Notes">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </Modal>
  )
}
