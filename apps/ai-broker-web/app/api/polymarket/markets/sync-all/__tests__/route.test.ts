import { beforeEach, describe, expect, it, vi } from 'vitest'

const syncAllMarkets = vi.hoisted(() => vi.fn())

vi.mock('@/packages/investing/src/prediction', () => ({
  syncAllMarkets,
  MARKET_PAGE_SIZE: 100,
  DEFAULT_SYNC_WALL_TIME_MS: 25_000,
}))

import { POST } from '../route'

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  syncAllMarkets.mockResolvedValue({
    markets: 100,
    pricePoints: 0,
    pages: 1,
    stoppedEarly: false,
  })
})

describe('POST /api/polymarket/markets/sync-all', () => {
  it('defaults to a capped market count and price history off', async () => {
    const req = new Request('https://autoinvestment.broker/api/polymarket/markets/sync-all', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    }) as any

    const res = await POST(req)
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.success).toBe(true)
    expect(syncAllMarkets).toHaveBeenCalledWith(1000, false, {
      pageSize: 100,
      maxWallTimeMs: 25_000,
    })
  })

  it('passes through opt-in price history and custom caps', async () => {
    syncAllMarkets.mockResolvedValue({
      markets: 50,
      pricePoints: 120,
      pages: 1,
      stoppedEarly: true,
      reason: 'wall_time_budget',
    })

    const req = new Request('https://autoinvestment.broker/api/polymarket/markets/sync-all', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        maxMarkets: 50,
        syncPriceHistory: true,
        pageSize: 25,
        maxWallTimeMs: 5_000,
      }),
    }) as any

    const res = await POST(req)
    const body = await res.json()

    expect(syncAllMarkets).toHaveBeenCalledWith(50, true, {
      pageSize: 25,
      maxWallTimeMs: 5_000,
    })
    expect(body.stoppedEarly).toBe(true)
    expect(body.reason).toBe('wall_time_budget')
    expect(body.pricePoints).toBe(120)
  })
})
