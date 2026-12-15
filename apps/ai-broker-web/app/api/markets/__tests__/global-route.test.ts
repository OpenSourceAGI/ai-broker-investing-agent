/**
 * @fileoverview GET /api/markets/global asks Dukascopy only for instruments
 * it knows, and survives Dukascopy / BufferFetcher failures without 500ing.
 */
import { beforeEach, describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { Instrument } from 'dukascopy-node'

const getRealTimeData = vi.hoisted(() => vi.fn(async () => ({ success: false })))
const getHistoricalData = vi.hoisted(() => vi.fn(async () => ({ success: false })))

const cacheRows = vi.hoisted(() => [] as Array<{
  symbol: string
  name: string
  country: string
  countryCode: string
  price: number
  dailyChange: number
  dailyChangePercent: number
  chartData: string
  volume: number
  monthlyChangePercent: number
  yearlyChangePercent: number
  lastFetched: Date
}>)

vi.mock('investing-live-data', () => ({
  getRealTimeData,
  getHistoricalData,
}))
vi.mock('@/lib/db', () => ({
  db: {
    select: () => ({
      from: () => ({
        // Drizzle's eq() is opaque here; return every cached row and let the
        // route's limit(1) take the first. Stale-cache tests seed one symbol.
        where: () => ({
          limit: async (n: number) => cacheRows.slice(0, n),
        }),
      }),
    }),
    insert: () => ({
      values: () => ({
        onConflictDoUpdate: async () => undefined,
      }),
    }),
  },
}))

import { GET } from '../global/route'

describe('GET /api/markets/global', () => {
  beforeEach(() => {
    cacheRows.length = 0
    getRealTimeData.mockReset()
    getHistoricalData.mockReset()
    getRealTimeData.mockResolvedValue({ success: false })
    getHistoricalData.mockResolvedValue({ success: false })
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('requests only instruments dukascopy-node supports', async () => {
    await GET(new NextRequest('http://localhost/api/markets/global'))
    const asked = getRealTimeData.mock.calls.map(([config]) => (config as { instrument: string }).instrument)
    expect(asked.length).toBeGreaterThan(0)
    expect(asked.filter((s) => !(s in Instrument))).toEqual([])
  })

  it('returns success with empty data when Dukascopy fails and cache is cold', async () => {
    getRealTimeData.mockRejectedValue(new Error('Request failed with status 403'))
    const res = await GET(new NextRequest('http://localhost/api/markets/global'))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.success).toBe(true)
    expect(json.data).toEqual([])
  })

  it('serves stale cache when Dukascopy real-time fetch fails', async () => {
    cacheRows.push({
      symbol: 'usa500idxusd',
      name: 'S&P 500',
      country: 'USA',
      countryCode: 'US',
      price: 5000,
      dailyChange: 10,
      dailyChangePercent: 0.2,
      chartData: JSON.stringify([4990, 5000]),
      volume: 1,
      monthlyChangePercent: 1,
      yearlyChangePercent: 10,
      // Older than the 5-minute TTL so a normal read would skip it.
      lastFetched: new Date(Date.now() - 60 * 60 * 1000),
    })
    getRealTimeData.mockResolvedValue({ success: false, error: 'Dukascopy WAF challenge' })

    const res = await GET(new NextRequest('http://localhost/api/markets/global'))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.success).toBe(true)
    expect(json.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'usa500idxusd',
          name: 'S&P 500',
          price: 5000,
        }),
      ]),
    )
  })

  it('keeps success when one instrument throws inside Promise.allSettled', async () => {
    getRealTimeData.mockImplementation(async ({ instrument }: { instrument: string }) => {
      if (instrument === 'usa30idxusd') {
        throw new Error('fetchBuffer boom')
      }
      return { success: false, error: 'no data' }
    })

    const res = await GET(new NextRequest('http://localhost/api/markets/global'))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.success).toBe(true)
    expect(Array.isArray(json.data)).toBe(true)
  })
})
