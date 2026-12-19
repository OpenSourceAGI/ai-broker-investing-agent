import { describe, expect, it } from 'vitest'
import {
  DEFAULT_OPERATOR_TAKER_FEE_SHARE_BPS,
  MAX_OPERATOR_TAKER_FEE_SHARE_BPS,
  MIN_OPERATOR_TAKER_FEE_SHARE_BPS,
  OUTCOME_INDEX,
} from '../constants.js'
import { CTF_EXCHANGE_ADDRESS, CONDITIONAL_TOKENS_CONTRACT } from '../contracts.js'
import { createInternalMarket, InternalMarketCatalog } from '../internal-markets.js'

describe('createInternalMarket', () => {
  it('creates a binary draft with default operator share', () => {
    const result = createInternalMarket({
      question: 'Will BTC close above 100k?',
      walletAddress: '0x1111111111111111111111111111111111111111',
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.market.source).toBe('internal')
    expect(result.market.status).toBe('draft')
    expect(result.market.operatorShareBps).toBe(DEFAULT_OPERATOR_TAKER_FEE_SHARE_BPS)
    expect(result.market.outcomes).toHaveLength(2)
    expect(result.market.outcomes[0]?.outcomeIndex).toBe(OUTCOME_INDEX.YES)
    expect(result.market.slug.length).toBeGreaterThan(0)
  })

  it('rejects operator shares outside the 20–45% band', () => {
    expect(
      createInternalMarket({
        question: 'Will rates fall this quarter?',
        operatorShareBps: MIN_OPERATOR_TAKER_FEE_SHARE_BPS - 1,
      }),
    ).toEqual({ ok: false, reason: 'INVALID_OPERATOR_SHARE_BPS' })

    expect(
      createInternalMarket({
        question: 'Will rates fall this quarter?',
        operatorShareBps: MAX_OPERATOR_TAKER_FEE_SHARE_BPS + 1,
      }),
    ).toEqual({ ok: false, reason: 'INVALID_OPERATOR_SHARE_BPS' })
  })

  it('rejects short questions', () => {
    expect(createInternalMarket({ question: 'Yes?' })).toEqual({
      ok: false,
      reason: 'QUESTION_TOO_SHORT',
    })
  })
})

describe('InternalMarketCatalog', () => {
  it('stores and lists markets newest first', () => {
    const catalog = new InternalMarketCatalog()
    const first = catalog.add({ question: 'Will unemployment stay below 5%?' })
    const second = catalog.add({ question: 'Will CPI print below 3% YoY?' })
    expect(first.ok && second.ok).toBe(true)
    const list = catalog.list()
    expect(list).toHaveLength(2)
    expect(list[0]?.id).toBe(second.ok ? second.market.id : '')
  })
})

describe('authentic Kuest contracts', () => {
  it('keeps CTF exchange and conditional tokens addresses', () => {
    expect(CTF_EXCHANGE_ADDRESS).toBe('0xaa1b8dE834E16eC69C044F5300041673C968c9eF')
    expect(CONDITIONAL_TOKENS_CONTRACT).toBe('0x4682048725865bf17067bd85fF518527A262A9C7')
  })
})
