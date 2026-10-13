import { describe, expect, it } from 'vitest'
import { formatMoney, parseMoney, signedUsd, usdFromRate } from '@shared/money'

describe('parseMoney', () => {
  it.each([
    ['540', 54000],
    ['1,234.56', 123456],
    ['€ 99.9', 9990],
    ['540,00', 54000],
    ['540,5', 54050],
    ['1.234,56', 123456],
    ['1,234', 123400],
    ['0.015', 2],
    ['', null],
    ['abc', null]
  ])('%s -> %s', (input, expected) => {
    expect(parseMoney(input)).toBe(expected)
  })
})

describe('conversion', () => {
  it('rounds USD to the cent', () => {
    expect(usdFromRate(54000, 1.1561)).toBe(62429) // 540 EUR at 1.1561 = 624.294
    expect(usdFromRate(12345, 1)).toBe(12345)
  })

  it('signs costs negative and inflows positive', () => {
    expect(signedUsd({ type: 'purchase', usdMinor: 100 })).toBe(-100)
    expect(signedUsd({ type: 'activation_fee', usdMinor: 100 })).toBe(-100)
    expect(signedUsd({ type: 'payout', usdMinor: 100 })).toBe(100)
    expect(signedUsd({ type: 'fee_refund', usdMinor: 100 })).toBe(100)
  })

  it('formats known and crypto currencies', () => {
    expect(formatMoney(54000, 'EUR')).toBe('€540.00')
    expect(formatMoney(-1999, 'USD')).toBe('−$19.99')
    expect(formatMoney(5000, 'USD', { signed: true })).toBe('+$50.00')
    expect(formatMoney(5000, 'USDT')).toBe('50.00 USDT')
  })
})
