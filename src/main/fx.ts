import { isIsoDate, today } from '@shared/dates'
import { USD_PEGGED } from '@shared/money'
import type { FxResult } from '@shared/types'
import type { DB } from './db/connection'

// Free ECB reference rates, no API key. Weekends and holidays resolve to the previous business day.
const API = 'https://api.frankfurter.dev/v1'

type FetchLike = (url: string, init?: { signal?: AbortSignal }) => Promise<{
  ok: boolean
  status: number
  json(): Promise<unknown>
}>

/** Rate to convert 1 unit of `currency` into USD on `date`, from the local cache or the Frankfurter API. */
export async function getUsdRate(
  db: DB,
  currency: string,
  date: string,
  fetchImpl: FetchLike = fetch
): Promise<FxResult> {
  const base = currency.trim().toUpperCase()
  if (!isIsoDate(date)) return { ok: false, error: 'Pick a valid date first' }
  if (USD_PEGGED.includes(base)) return { ok: true, rate: 1, rateDate: date, source: 'usd' }

  const now = today()
  const day = date > now ? now : date
  const cached = db
    .prepare(`SELECT rate, rate_date FROM fx_rates WHERE date = ? AND base = ? AND quote = 'USD'`)
    .get(day, base) as { rate: number; rate_date: string } | undefined
  if (cached) return { ok: true, rate: cached.rate, rateDate: cached.rate_date, source: 'auto' }

  let res: Awaited<ReturnType<FetchLike>>
  try {
    res = await fetchImpl(`${API}/${day}?base=${encodeURIComponent(base)}&symbols=USD`, {
      signal: AbortSignal.timeout(10_000)
    })
  } catch {
    return { ok: false, error: 'Could not reach the rate service. Check your connection, or enter the USD amount.' }
  }
  if (res.status === 404) {
    return { ok: false, error: `No ECB rate for ${base}. Enter the USD amount your bank charged.` }
  }
  if (!res.ok) return { ok: false, error: `Rate service error (${res.status}). Enter the USD amount manually.` }

  const body = (await res.json()) as { date?: string; rates?: Record<string, number> }
  const rate = body.rates?.USD
  if (!rate || !body.date) return { ok: false, error: `No USD rate returned for ${base}. Enter it manually.` }

  // Past rates never change, so cache them. Today's rate may still be revised.
  if (day < now) {
    db.prepare(
      `INSERT OR REPLACE INTO fx_rates (date, base, quote, rate, rate_date) VALUES (?, ?, 'USD', ?, ?)`
    ).run(day, base, rate, body.date)
  }
  return { ok: true, rate, rateDate: body.date, source: 'auto' }
}
