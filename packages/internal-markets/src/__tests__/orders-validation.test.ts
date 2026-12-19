import { describe, expect, it } from 'vitest'
import { ORDER_SIDE } from '../constants.js'
import {
  calculateBuyOrderFundingRequirement,
  MIN_LIMIT_ORDER_SHARES,
  MIN_MARKET_BUY_AMOUNT,
  validateOrder,
} from '../orders/validation.js'

function baseArgs(overrides: Partial<Parameters<typeof validateOrder>[0]> = {}) {
  return {
    isLoading: false,
    isConnected: true,
    user: { id: 'user-1' },
    market: { id: 'market-1' },
    outcome: { id: 'outcome-1' },
    amountNumber: 10,
    side: ORDER_SIDE.BUY,
    isLimitOrder: false,
    limitPrice: '50',
    limitShares: '10',
    availableBalance: 100,
    availableShares: 0,
    limitExpirationOption: 'never' as const,
    limitExpirationTimestamp: null,
    ...overrides,
  }
}

describe('validateOrder', () => {
  it('calculates buy funding requirements with the trading fee buffer', () => {
    expect(calculateBuyOrderFundingRequirement(9.98)).toBeCloseTo(10.1796)
  })

  it('rejects when loading or disconnected', () => {
    expect(validateOrder(baseArgs({ isLoading: true }))).toEqual({ ok: false, reason: 'IS_LOADING' })
    expect(validateOrder(baseArgs({ isConnected: false }))).toEqual({ ok: false, reason: 'NOT_CONNECTED' })
  })

  it('rejects missing entities', () => {
    expect(validateOrder(baseArgs({ user: null }))).toEqual({ ok: false, reason: 'MISSING_USER' })
    expect(validateOrder(baseArgs({ market: null }))).toEqual({ ok: false, reason: 'MISSING_MARKET' })
    expect(validateOrder(baseArgs({ outcome: null }))).toEqual({ ok: false, reason: 'MISSING_OUTCOME' })
  })

  it('enforces market min buy amount and balance', () => {
    expect(validateOrder(baseArgs({ amountNumber: 0 }))).toEqual({ ok: false, reason: 'INVALID_AMOUNT' })
    expect(validateOrder(baseArgs({ amountNumber: MIN_MARKET_BUY_AMOUNT - 0.01 }))).toEqual({
      ok: false,
      reason: 'MARKET_MIN_AMOUNT',
    })
    expect(validateOrder(baseArgs({ amountNumber: 100.01, availableBalance: 100 }))).toEqual({
      ok: false,
      reason: 'INSUFFICIENT_BALANCE',
    })
    expect(validateOrder(baseArgs({ amountNumber: 100, availableBalance: 100 }))).toEqual({ ok: true })
  })

  it('enforces limit order min shares', () => {
    expect(
      validateOrder(
        baseArgs({
          isLimitOrder: true,
          limitPrice: '50',
          limitShares: String(MIN_LIMIT_ORDER_SHARES - 0.001),
        }),
      ),
    ).toEqual({ ok: false, reason: 'LIMIT_SHARES_TOO_LOW' })
  })
})
