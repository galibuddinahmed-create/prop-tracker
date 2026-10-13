import { COST_TYPES } from './labels'
import type { Transaction, TxType } from './types'

/** Currencies treated as 1:1 with USD, so no rate lookup is needed. */
export const USD_PEGGED = ['USD', 'USDT', 'USDC']

export const CURRENCIES = [
  'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'CHF', 'JPY', 'NZD', 'SGD', 'HKD', 'SEK', 'NOK', 'DKK',
  'PLN', 'CZK', 'HUF', 'RON', 'TRY', 'ZAR', 'INR', 'IDR', 'MYR', 'PHP', 'THB', 'KRW', 'CNY',
  'ILS', 'MXN', 'BRL', 'AED', 'SAR', 'NGN', 'KES', 'PKR', 'BDT', 'USDT', 'USDC'
]

export function toMinor(value: number): number {
  return Math.round(value * 100)
}

export function fromMinor(minor: number): number {
  return minor / 100
}

/**
 * Parses user-typed amounts like "1,234.56", "540", "540,00" (decimal comma) or "€ 99.9".
 * Returns minor units, or null when the text is not a number.
 */
export function parseMoney(input: string): number | null {
  let s = input.trim().replace(/[^\d.,-]/g, '')
  if (!s || s === '-' || s === '.' || s === ',') return null
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  const decimals = s.length - lastComma - 1
  if (lastComma > -1 && lastDot === -1 && s.indexOf(',') === lastComma && (decimals === 1 || decimals === 2)) {
    // "540,00" style decimal comma
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (lastComma > lastDot && lastDot > -1) {
    // "1.234,56" European grouping
    s = s.replace(/\./g, '').replace(',', '.')
  } else {
    s = s.replace(/,/g, '')
  }
  const n = Number(s)
  return Number.isFinite(n) ? toMinor(n) : null
}

export function parseNumber(input: string): number | null {
  const minor = parseMoney(input)
  return minor === null ? null : fromMinor(minor)
}

export function minorToInput(minor: number | null | undefined): string {
  return minor === null || minor === undefined ? '' : fromMinor(minor).toFixed(2)
}

export function usdFromRate(amountMinor: number, rate: number): number {
  return Math.round(amountMinor * rate)
}

export function rateFromAmounts(amountMinor: number, usdMinor: number): number | null {
  if (!amountMinor) return null
  return usdMinor / amountMinor
}

const formatters = new Map<string, Intl.NumberFormat>()

export function formatMoney(minor: number, currency: string, opts: { signed?: boolean } = {}): string {
  const value = fromMinor(minor)
  let f = formatters.get(currency)
  if (!f) {
    try {
      f = new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })
    } catch {
      f = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }
    formatters.set(currency, f)
  }
  const text = f.resolvedOptions().style === 'currency' ? f.format(Math.abs(value)) : `${f.format(Math.abs(value))} ${currency}`
  const sign = value < 0 ? '−' : opts.signed && value > 0 ? '+' : ''
  return sign + text
}

export function formatUsd(minor: number, opts: { signed?: boolean } = {}): string {
  return formatMoney(minor, 'USD', opts)
}

export function formatRate(rate: number): string {
  return rate >= 100 ? rate.toFixed(2) : rate >= 1 ? rate.toFixed(4) : rate.toPrecision(4)
}

export function formatSize(size: number, currency: string): string {
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(size)} ${currency}`
}

export function isCost(type: TxType): boolean {
  return COST_TYPES.includes(type)
}

/** USD value with sign: costs negative, refunds and payouts positive. */
export function signedUsd(tx: Pick<Transaction, 'type' | 'usdMinor'>): number {
  return isCost(tx.type) ? -tx.usdMinor : tx.usdMinor
}
