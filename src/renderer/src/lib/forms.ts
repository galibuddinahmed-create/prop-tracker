import { parseNumber } from '@shared/money'
import type { TxInput, TxType } from '@shared/types'

/** Parses an optional numeric field: blank is null, junk is an error. */
export function optionalNumber(s: string, label: string): number | null {
  if (!s.trim()) return null
  const n = parseNumber(s)
  if (n === null) throw new Error(`${label} is not a number`)
  return n
}

/** Default values for the optional transaction columns. */
export function txExtras(type: TxType, date: string): Omit<
  TxInput,
  'accountId' | 'stageId' | 'amountMinor' | 'currency' | 'fxRateToUsd' | 'usdMinor' | 'fxSource' | 'fxRateDate'
> {
  return {
    type,
    status: 'completed',
    date,
    listPriceMinor: null,
    discountCode: '',
    grossProfitMinor: null,
    splitPct: null,
    payoutMethod: null,
    requestedDate: null,
    notes: ''
  }
}
