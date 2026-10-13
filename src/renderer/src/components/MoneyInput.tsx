import { useEffect, useRef, useState } from 'react'
import { formatDate } from '@shared/dates'
import { CURRENCIES, USD_PEGGED, minorToInput, parseMoney, usdFromRate } from '@shared/money'
import type { FxSource, Transaction, TxInput } from '@shared/types'
import { api } from '../lib/api'
import { Button, Input, Select, cx } from './ui'

export interface MoneyValue {
  amount: string
  currency: string
  rate: string
  usd: string
  source: FxSource
  rateDate: string | null
}

export function emptyMoney(currency = 'USD', amount = ''): MoneyValue {
  const pegged = USD_PEGGED.includes(currency)
  return { amount, currency, rate: pegged ? '1' : '', usd: pegged ? amount : '', source: pegged ? 'usd' : 'auto', rateDate: null }
}

export function moneyFromTx(tx: Pick<Transaction, 'amountMinor' | 'currency' | 'fxRateToUsd' | 'usdMinor' | 'fxSource' | 'fxRateDate'>): MoneyValue {
  return {
    amount: minorToInput(tx.amountMinor),
    currency: tx.currency,
    rate: String(tx.fxRateToUsd),
    usd: minorToInput(tx.usdMinor),
    source: tx.fxSource,
    rateDate: tx.fxRateDate
  }
}

type MoneyFields = Pick<TxInput, 'amountMinor' | 'currency' | 'fxRateToUsd' | 'usdMinor' | 'fxSource' | 'fxRateDate'>

/** Converts the form value into transaction fields, or returns an error message. */
export function moneyToTx(v: MoneyValue, what = 'Amount'): MoneyFields | string {
  const amountMinor = parseMoney(v.amount)
  if (amountMinor === null || amountMinor < 0) return `${what}: enter an amount`
  const usdMinor = parseMoney(v.usd)
  if (usdMinor === null || usdMinor < 0) return `${what}: the USD amount is missing. Wait for the rate or type it in.`
  const rate = Number(v.rate) || (amountMinor ? usdMinor / amountMinor : 1)
  return {
    amountMinor,
    currency: v.currency,
    fxRateToUsd: rate,
    usdMinor,
    fxSource: v.source,
    fxRateDate: v.source === 'manual' ? null : v.rateDate
  }
}

function round6(n: number): string {
  return String(Math.round(n * 1e6) / 1e6)
}

/** Sets the amount and recomputes the USD figure from the current rate. */
export function withAmount(v: MoneyValue, amount: string): MoneyValue {
  return withUsd({ ...v, amount })
}

function withUsd(v: MoneyValue): MoneyValue {
  const amount = parseMoney(v.amount)
  const rate = Number(v.rate)
  if (amount === null || !(rate > 0)) return { ...v, usd: v.source === 'manual' ? v.usd : '' }
  return { ...v, usd: minorToInput(usdFromRate(amount, rate)) }
}

/**
 * Amount + currency, with the USD equivalent filled in from the ECB rate for `date`.
 * Editing the rate or the USD figure switches to a manual override (e.g. what your card actually charged).
 */
export function MoneyInput({
  value,
  onChange,
  date,
  label = 'Amount'
}: {
  value: MoneyValue
  onChange: (v: MoneyValue) => void
  date: string
  label?: string
}) {
  const [status, setStatus] = useState<{ kind: 'idle' | 'loading' | 'error'; message?: string }>({ kind: 'idle' })
  const latest = useRef(value)
  latest.current = value
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  // When editing an existing entry the stored rate is kept; only a currency or date change fetches again.
  const fetchedKey = useRef<string | null>(value.rate ? `${value.currency}|${date}` : null)
  const pegged = USD_PEGGED.includes(value.currency)

  const fetchRate = (force: boolean): void => {
    const key = `${value.currency}|${date}`
    if (!force && fetchedKey.current === key) return
    fetchedKey.current = key
    if (pegged) {
      setStatus({ kind: 'idle' })
      onChangeRef.current(withUsd({ ...latest.current, rate: '1', source: 'usd', rateDate: date }))
      return
    }
    setStatus({ kind: 'loading' })
    void api.getUsdRate(value.currency, date).then((res) => {
      if (fetchedKey.current !== key) return // a newer request superseded this one
      if (res.ok) {
        setStatus({ kind: 'idle' })
        onChangeRef.current(withUsd({ ...latest.current, rate: round6(res.rate), source: res.source, rateDate: res.rateDate }))
      } else {
        setStatus({ kind: 'error', message: res.error })
      }
    })
  }

  useEffect(() => {
    fetchRate(false)
  }, [value.currency, date])

  const amountMinor = parseMoney(value.amount)
  const options = CURRENCIES.includes(value.currency) ? CURRENCIES : [value.currency, ...CURRENCIES]

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
      <div className="grid grid-cols-[1fr_6.5rem_7rem_1fr] gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-zinc-400">{label}</span>
          <Input
            inputMode="decimal"
            placeholder="0.00"
            value={value.amount}
            onChange={(e) => onChange(withUsd({ ...value, amount: e.target.value }))}
            className="num"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-zinc-400">Currency</span>
          <Select
            value={value.currency}
            onChange={(e) => {
              const currency = e.target.value
              const isPegged = USD_PEGGED.includes(currency)
              onChange(withUsd({ ...value, currency, rate: isPegged ? '1' : '', source: isPegged ? 'usd' : 'auto' }))
            }}
          >
            {options.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-zinc-400">Rate → USD</span>
          <Input
            inputMode="decimal"
            value={value.rate}
            disabled={pegged}
            placeholder={status.kind === 'loading' ? '…' : ''}
            onChange={(e) => onChange(withUsd({ ...value, rate: e.target.value, source: 'manual' }))}
            className="num"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-zinc-400">USD equivalent</span>
          <Input
            inputMode="decimal"
            value={value.usd}
            disabled={pegged}
            placeholder={status.kind === 'loading' ? 'Fetching rate…' : '0.00'}
            onChange={(e) => {
              const usd = parseMoney(e.target.value)
              const rate = usd !== null && amountMinor ? round6(usd / amountMinor) : value.rate
              onChange({ ...value, usd: e.target.value, rate, source: 'manual' })
            }}
            className="num"
          />
        </label>
      </div>
      <div className="mt-2 flex min-h-6 items-center justify-between gap-2 text-xs">
        <span
          className={cx(
            status.kind === 'error' ? 'text-amber-400' : 'text-zinc-500',
            value.source === 'manual' && status.kind !== 'error' && 'text-sky-400'
          )}
        >
          {pegged
            ? `${value.currency} counted 1:1 as USD`
            : status.kind === 'loading'
              ? 'Fetching the ECB rate…'
              : status.kind === 'error'
                ? status.message
                : value.source === 'manual'
                  ? 'Manual rate: your own figure is used'
                  : value.rateDate
                    ? `ECB rate from ${formatDate(value.rateDate)}${value.rateDate !== date ? ' (last business day)' : ''}: 1 ${value.currency} = ${value.rate} USD`
                    : ''}
        </span>
        {!pegged && (value.source === 'manual' || status.kind === 'error') && (
          <Button size="sm" variant="ghost" onClick={() => fetchRate(true)}>
            Use ECB rate
          </Button>
        )}
      </div>
    </div>
  )
}

