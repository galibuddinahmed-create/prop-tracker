import { useState } from 'react'
import { today } from '@shared/dates'
import { CHALLENGE_TYPES, PLATFORMS } from '@shared/labels'
import { describePolicy, firstStage, pickPolicy, stageLabel } from '@shared/loginPolicy'
import { parseMoney, parseNumber } from '@shared/money'
import type { Account, AccountInput, ChallengeType, Firm, LoginPolicy } from '@shared/types'
import { api, useSubmit } from '../lib/api'
import { txExtras } from '../lib/forms'
import { LoginPolicyPicker } from './LoginPolicyPicker'
import { MoneyInput, emptyMoney, moneyToTx, type MoneyValue } from './MoneyInput'
import { Button, Field, FormFooter, Input, Modal, Select, Textarea } from './ui'

const BALANCE_CURRENCIES = ['USD', 'EUR', 'GBP', 'AUD', 'CAD', 'CHF', 'JPY', 'NZD']

/** Create a new challenge purchase, or edit an existing account's details. */
export function AccountFormModal({
  firms,
  existing,
  onClose,
  onSaved
}: {
  firms: Firm[]
  existing?: Account
  onClose: () => void
  onSaved: (id: number) => void
}) {
  const [firmId, setFirmId] = useState(existing?.firmId ?? firms[0]?.id ?? 0)
  const [label, setLabel] = useState(existing?.label ?? '')
  const [programName, setProgramName] = useState(existing?.programName ?? '')
  const [challengeType, setChallengeType] = useState<ChallengeType>(existing?.challengeType ?? '2_step')
  const [accountSize, setAccountSize] = useState(existing ? String(existing.accountSize) : '100000')
  const [accountCurrency, setAccountCurrency] = useState(existing?.accountCurrency ?? 'USD')
  const [platform, setPlatform] = useState(existing?.platform ?? 'MT5')
  const [purchaseDate, setPurchaseDate] = useState(existing?.purchaseDate ?? today())
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const firm = firms.find((f) => f.id === firmId)
  const [policy, setPolicy] = useState<LoginPolicy>(pickPolicy(existing ?? firm ?? { newLoginPerPhase: true, newLoginOnFunded: true, newLoginPerFundedCycle: true }))
  const [policyOpen, setPolicyOpen] = useState(false)

  const [login, setLogin] = useState('')
  const [server, setServer] = useState('')
  const [price, setPrice] = useState<MoneyValue>(emptyMoney('USD'))
  const [listPrice, setListPrice] = useState('')
  const [discountCode, setDiscountCode] = useState('')
  const { busy, error, run } = useSubmit()

  const changeFirm = (id: number): void => {
    setFirmId(id)
    const f = firms.find((x) => x.id === id)
    if (f && !existing) setPolicy(pickPolicy(f))
  }

  const submit = (): Promise<void> =>
    run(async () => {
      const size = parseNumber(accountSize)
      if (size === null) throw new Error('Account size must be a number')
      const account: AccountInput = {
        firmId,
        label,
        programName,
        challengeType,
        accountSize: size,
        accountCurrency,
        platform,
        purchaseDate,
        closed: existing?.closed ?? false,
        notes,
        ...policy
      }
      if (existing) {
        await api.updateAccount(existing.id, account)
        onSaved(existing.id)
        return
      }
      let purchase = null
      if (price.amount.trim()) {
        const m = moneyToTx(price, 'Price paid')
        if (typeof m === 'string') throw new Error(m)
        purchase = { ...txExtras('purchase', purchaseDate), ...m, listPriceMinor: parseMoney(listPrice), discountCode }
      }
      const id = await api.createAccount({
        account,
        firstStage: { login, server, startDate: purchaseDate, startingBalance: size },
        purchase
      })
      onSaved(id)
    })

  const start = stageLabel(firstStage(challengeType))

  return (
    <Modal
      wide
      title={existing ? 'Edit account' : 'New challenge purchase'}
      subtitle={existing ? undefined : 'One purchase is followed through every phase and funded cycle, whatever login each one has.'}
      onClose={onClose}
      footer={<FormFooter error={error} busy={busy} onCancel={onClose} onSubmit={submit} submitLabel={existing ? 'Save' : 'Add account'} />}
    >
      <div className="grid grid-cols-3 gap-3">
        <Field label="Prop firm">
          <Select value={firmId} onChange={(e) => changeFirm(Number(e.target.value))}>
            {firms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Program" hint="e.g. Classic, Swing, Rapid">
          <Input value={programName} onChange={(e) => setProgramName(e.target.value)} placeholder="Program name" />
        </Field>
        <Field label="Your label (optional)" hint="Shown instead of program + size">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. FTMO #3" />
        </Field>
        <Field label="Challenge type">
          <Select value={challengeType} onChange={(e) => setChallengeType(e.target.value as ChallengeType)}>
            {CHALLENGE_TYPES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Account size">
          <div className="flex gap-2">
            <Input className="num min-w-0" inputMode="decimal" value={accountSize} onChange={(e) => setAccountSize(e.target.value)} />
            <Select className="w-24 shrink-0" value={accountCurrency} onChange={(e) => setAccountCurrency(e.target.value)}>
              {BALANCE_CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </div>
        </Field>
        <Field label="Platform">
          <Select value={platform} onChange={(e) => setPlatform(e.target.value)}>
            {PLATFORMS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
        <Field label="Purchase date">
          <Input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
        </Field>
      </div>

      <div className="rounded-lg border border-zinc-800 px-3 py-2.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-zinc-400">Account numbers</div>
            <div className="text-sm text-zinc-200">{describePolicy(policy)}</div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => setPolicyOpen((o) => !o)}>
            {policyOpen ? 'Done' : 'Change for this account'}
          </Button>
        </div>
        {policyOpen && (
          <div className="mt-3">
            <LoginPolicyPicker value={policy} onChange={setPolicy} />
          </div>
        )}
      </div>

      {!existing && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`${start} login / account number`} hint="Leave blank if the credentials haven't arrived yet">
              <Input className="font-mono" value={login} onChange={(e) => setLogin(e.target.value)} placeholder="e.g. 1510034567" />
            </Field>
            <Field label="Server">
              <Input value={server} onChange={(e) => setServer(e.target.value)} placeholder="e.g. FTMO-Demo2" />
            </Field>
          </div>
          <MoneyInput label="Price paid" value={price} onChange={setPrice} date={purchaseDate} />
          <div className="grid grid-cols-2 gap-3">
            <Field label={`List price before discount (${price.currency}, optional)`}>
              <Input className="num" inputMode="decimal" value={listPrice} onChange={(e) => setListPrice(e.target.value)} />
            </Field>
            <Field label="Discount code (optional)">
              <Input value={discountCode} onChange={(e) => setDiscountCode(e.target.value)} />
            </Field>
          </div>
        </>
      )}
      <Field label="Notes">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </Modal>
  )
}
