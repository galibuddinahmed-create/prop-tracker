import { useState } from 'react'
import { today } from '@shared/dates'
import { COST_TYPES, PAYOUT_METHODS, TX_TYPE_LABEL } from '@shared/labels'
import { stageLabel } from '@shared/loginPolicy'
import { formatMoney, minorToInput, parseMoney, parseNumber } from '@shared/money'
import type { AccountDetail, PayoutMethod, Transaction, TxStatus, TxType } from '@shared/types'
import { api, useSubmit } from '../lib/api'
import { optionalNumber, txExtras } from '../lib/forms'
import { MoneyInput, emptyMoney, moneyFromTx, moneyToTx, withAmount, type MoneyValue } from './MoneyInput'
import { Button, Checkbox, Field, FormFooter, Input, Modal, Select, Textarea } from './ui'

/** Record a payout, with an optional fee refund and the start of a new funded cycle. */
export function PayoutModal({ detail, onClose, onDone }: { detail: AccountDetail; onClose: () => void; onDone: () => void }) {
  const { account } = detail
  const latest = detail.stages.at(-1)
  const canCycle = latest?.kind === 'funded' && latest.result === 'in_progress'
  const purchase = detail.transactions.find((t) => t.type === 'purchase')
  const alreadyRefunded = detail.transactions.some((t) => t.type === 'fee_refund' && t.status !== 'rejected')

  const [status, setStatus] = useState<TxStatus>('completed')
  const [requestedDate, setRequestedDate] = useState(today())
  const [receivedDate, setReceivedDate] = useState(today())
  const [gross, setGross] = useState('')
  const [split, setSplit] = useState('80')
  const [money, setMoney] = useState<MoneyValue>(emptyMoney(account.accountCurrency))
  const [method, setMethod] = useState<PayoutMethod>('bank')
  const [notes, setNotes] = useState('')
  const [refundOn, setRefundOn] = useState(false)
  const [refund, setRefund] = useState<MoneyValue>(
    purchase ? emptyMoney(purchase.currency, minorToInput(purchase.amountMinor)) : emptyMoney('USD')
  )
  const [newCycle, setNewCycle] = useState(canCycle && account.newLoginPerFundedCycle)
  const [cycleLogin, setCycleLogin] = useState(account.newLoginPerFundedCycle ? '' : (latest?.login ?? ''))
  const [cycleServer, setCycleServer] = useState(latest?.server ?? '')
  const [cycleEndBalance, setCycleEndBalance] = useState('')
  const { busy, error, run } = useSubmit()

  const date = status === 'completed' ? receivedDate : requestedDate
  const grossMinor = parseMoney(gross)
  const splitPct = parseNumber(split)
  const share = grossMinor !== null && splitPct !== null ? Math.round((grossMinor * splitPct) / 100) : null

  const submit = (): Promise<void> =>
    run(async () => {
      const m = moneyToTx(money, 'Amount received')
      if (typeof m === 'string') throw new Error(m)
      let refundTx = null
      if (refundOn) {
        const r = moneyToTx(refund, 'Refund')
        if (typeof r === 'string') throw new Error(r)
        refundTx = { ...txExtras('fee_refund', date), ...r, status }
      }
      await api.addPayout({
        accountId: account.id,
        stageId: latest?.kind === 'funded' ? latest.id : null,
        payout: {
          ...txExtras('payout', date),
          ...m,
          status,
          requestedDate,
          grossProfitMinor: grossMinor,
          splitPct,
          payoutMethod: method,
          notes
        },
        refund: refundTx,
        newCycle:
          canCycle && newCycle
            ? {
                login: cycleLogin,
                server: cycleServer,
                startDate: null,
                startingBalance: account.accountSize || null,
                endingBalance: optionalNumber(cycleEndBalance, 'Ending balance')
              }
            : null
      })
      onDone()
    })

  return (
    <Modal
      wide
      title="Record payout"
      subtitle={latest?.kind === 'funded' ? `${stageLabel(latest)} · login ${latest.login || '—'}` : undefined}
      onClose={onClose}
      footer={<FormFooter error={error} busy={busy} onCancel={onClose} onSubmit={submit} variant="success" submitLabel="Save payout" />}
    >
      <div className="grid grid-cols-4 gap-3">
        <Field label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value as TxStatus)}>
            <option value="completed">Received</option>
            <option value="pending">Requested, pending</option>
            <option value="rejected">Rejected</option>
          </Select>
        </Field>
        <Field label="Requested on">
          <Input type="date" value={requestedDate} onChange={(e) => setRequestedDate(e.target.value)} />
        </Field>
        {status === 'completed' && (
          <Field label="Received on">
            <Input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} />
          </Field>
        )}
        <Field label="Method">
          <Select value={method} onChange={(e) => setMethod(e.target.value as PayoutMethod)}>
            {PAYOUT_METHODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-[1fr_8rem_1fr] items-end gap-3">
        <Field label={`Gross profit on the account (${account.accountCurrency})`}>
          <Input className="num" inputMode="decimal" value={gross} onChange={(e) => setGross(e.target.value)} placeholder="optional" />
        </Field>
        <Field label="Your split %">
          <Input className="num" inputMode="decimal" value={split} onChange={(e) => setSplit(e.target.value)} />
        </Field>
        <div className="flex h-8.5 items-center gap-2 text-sm text-zinc-400">
          {share !== null && (
            <>
              Your share: <span className="num text-zinc-100">{formatMoney(share, account.accountCurrency)}</span>
              {money.currency !== account.accountCurrency && <span className="text-xs">(paid in {money.currency})</span>}
              <Button size="sm" variant="ghost" onClick={() => setMoney(withAmount(money, minorToInput(share)))}>
                Use
              </Button>
            </>
          )}
        </div>
      </div>
      <MoneyInput label="Amount received" value={money} onChange={setMoney} date={date} />

      <div className="space-y-3 rounded-lg border border-zinc-800 p-3">
        <Checkbox
          checked={refundOn}
          onChange={setRefundOn}
          label="The challenge fee was refunded with this payout"
          description={
            alreadyRefunded
              ? 'This account already has a fee refund recorded.'
              : 'Recorded separately so it offsets your cost instead of counting as profit.'
          }
        />
        {refundOn && <MoneyInput label="Refund amount" value={refund} onChange={setRefund} date={date} />}
      </div>

      {canCycle && (
        <div className="space-y-3 rounded-lg border border-zinc-800 p-3">
          <Checkbox
            checked={newCycle}
            onChange={setNewCycle}
            label={`Start funded cycle ${latest.number + 1}`}
            description={
              account.newLoginPerFundedCycle
                ? `${detail.firm.name} issues a new login for each funded cycle.`
                : 'Tick this if the payout resets the account into a new cycle.'
            }
          />
          {newCycle && (
            <div className="grid grid-cols-3 gap-3">
              <Field label={`Cycle ${latest.number + 1} login`}>
                <Input className="font-mono" value={cycleLogin} onChange={(e) => setCycleLogin(e.target.value)} placeholder="New account number" />
              </Field>
              <Field label="Server">
                <Input value={cycleServer} onChange={(e) => setCycleServer(e.target.value)} />
              </Field>
              <Field label={`Cycle ${latest.number} ending balance`}>
                <Input className="num" inputMode="decimal" value={cycleEndBalance} onChange={(e) => setCycleEndBalance(e.target.value)} placeholder="optional" />
              </Field>
            </div>
          )}
        </div>
      )}
      <Field label="Notes">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </Modal>
  )
}

/** Add a cost or refund, or edit any money entry (including payouts). */
export function TransactionModal({
  detail,
  existing,
  onClose,
  onDone
}: {
  detail: AccountDetail
  existing?: Transaction
  onClose: () => void
  onDone: () => void
}) {
  const purchase = detail.transactions.find((t) => t.type === 'purchase')
  const [type, setType] = useState<TxType>(existing?.type ?? (purchase ? 'addon' : 'purchase'))
  const [status, setStatus] = useState<TxStatus>(existing?.status ?? 'completed')
  const [date, setDate] = useState(existing?.date ?? today())
  const [money, setMoney] = useState<MoneyValue>(existing ? moneyFromTx(existing) : emptyMoney(purchase?.currency ?? 'USD'))
  const [stageId, setStageId] = useState<number | null>(existing ? existing.stageId : (detail.stages.at(-1)?.id ?? null))
  const [listPrice, setListPrice] = useState(minorToInput(existing?.listPriceMinor))
  const [discountCode, setDiscountCode] = useState(existing?.discountCode ?? '')
  const [gross, setGross] = useState(minorToInput(existing?.grossProfitMinor))
  const [split, setSplit] = useState(existing?.splitPct?.toString() ?? '')
  const [method, setMethod] = useState<PayoutMethod>(existing?.payoutMethod ?? 'bank')
  const [requestedDate, setRequestedDate] = useState(existing?.requestedDate ?? '')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const { busy, error, run } = useSubmit()

  const types: TxType[] = existing ? [...COST_TYPES, 'fee_refund', 'payout'] : [...COST_TYPES, 'fee_refund']

  const submit = (): Promise<void> =>
    run(async () => {
      const m = moneyToTx(money)
      if (typeof m === 'string') throw new Error(m)
      const input = {
        ...txExtras(type, date),
        ...m,
        accountId: detail.account.id,
        stageId,
        status,
        notes,
        listPriceMinor: type === 'purchase' ? parseMoney(listPrice) : null,
        discountCode: type === 'purchase' ? discountCode : '',
        grossProfitMinor: type === 'payout' ? parseMoney(gross) : null,
        splitPct: type === 'payout' ? optionalNumber(split, 'Split %') : null,
        payoutMethod: type === 'payout' ? method : null,
        requestedDate: type === 'payout' && requestedDate ? requestedDate : null
      }
      if (existing) await api.updateTransaction(existing.id, input)
      else await api.addTransaction(input)
      onDone()
    })

  return (
    <Modal
      wide
      title={existing ? `Edit ${TX_TYPE_LABEL[existing.type].toLowerCase()}` : 'Add cost or refund'}
      onClose={onClose}
      footer={<FormFooter error={error} busy={busy} onCancel={onClose} onSubmit={submit} />}
    >
      <div className="grid grid-cols-4 gap-3">
        <Field label="Type">
          <Select value={type} onChange={(e) => setType(e.target.value as TxType)}>
            {types.map((t) => (
              <option key={t} value={t}>
                {TX_TYPE_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value as TxStatus)}>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </Select>
        </Field>
        <Field label="Stage">
          <Select value={stageId ?? ''} onChange={(e) => setStageId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Whole account</option>
            {detail.stages.map((s) => (
              <option key={s.id} value={s.id}>
                {stageLabel(s)}
                {s.login ? ` · ${s.login}` : ''}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <MoneyInput value={money} onChange={setMoney} date={date} />
      {type === 'purchase' && (
        <div className="grid grid-cols-2 gap-3">
          <Field label={`List price before discount (${money.currency})`}>
            <Input className="num" inputMode="decimal" value={listPrice} onChange={(e) => setListPrice(e.target.value)} placeholder="optional" />
          </Field>
          <Field label="Discount code">
            <Input value={discountCode} onChange={(e) => setDiscountCode(e.target.value)} placeholder="optional" />
          </Field>
        </div>
      )}
      {type === 'payout' && (
        <div className="grid grid-cols-4 gap-3">
          <Field label={`Gross profit (${detail.account.accountCurrency})`}>
            <Input className="num" inputMode="decimal" value={gross} onChange={(e) => setGross(e.target.value)} />
          </Field>
          <Field label="Split %">
            <Input className="num" inputMode="decimal" value={split} onChange={(e) => setSplit(e.target.value)} />
          </Field>
          <Field label="Method">
            <Select value={method} onChange={(e) => setMethod(e.target.value as PayoutMethod)}>
              {PAYOUT_METHODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Requested on">
            <Input type="date" value={requestedDate} onChange={(e) => setRequestedDate(e.target.value)} />
          </Field>
        </div>
      )}
      <Field label="Notes">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </Modal>
  )
}
