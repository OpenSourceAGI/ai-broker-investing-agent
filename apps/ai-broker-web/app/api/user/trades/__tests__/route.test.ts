/**
 * @fileoverview Route tests for /api/user/trades: request validation, cash
 * checks, trade/portfolio/position writes, and history retrieval.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/db', () => ({ db: {} }))
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession: vi.fn() } } }))

import { db } from '@/lib/db'
import { auth } from '@/lib/auth'
import { createFakeDb, jsonRequest } from '../../../__tests__/helpers/fake-db'
import { GET, POST } from '../route'

const getSession = auth.api.getSession as unknown as ReturnType<typeof vi.fn>
const url = 'http://localhost/api/user/trades'

function setupDb(options: Parameters<typeof createFakeDb>[0]) {
  const fake = createFakeDb(options)
  Object.assign(db as unknown as Record<string, unknown>, fake)
  return fake
}

const order = (over: Record<string, unknown> = {}) => ({ symbol: 'aapl', action: 'buy', shares: 10, price: 100, ...over })

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  getSession.mockResolvedValue({ user: { id: 'u1' } })
})

describe('POST /api/user/trades validation', () => {
  it('requires a signed-in user', async () => {
    getSession.mockResolvedValue(null)
    setupDb({})
    expect((await POST(jsonRequest(url, 'POST', order()))).status).toBe(401)
  })

  it.each(['symbol', 'action', 'shares', 'price'])('requires %s', async (field) => {
    const fake = setupDb({})
    const res = await POST(jsonRequest(url, 'POST', order({ [field]: undefined })))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Missing required fields' })
    expect(fake.calls.select).toBeUndefined()
  })

  it('rejects unknown actions and non-positive share counts', async () => {
    setupDb({})
    const bad = await POST(jsonRequest(url, 'POST', order({ action: 'hodl' })))
    expect(bad.status).toBe(400)
    expect(await bad.json()).toEqual({ error: 'Invalid action' })

    const negative = await POST(jsonRequest(url, 'POST', order({ shares: -1 })))
    expect(negative.status).toBe(400)
    expect(await negative.json()).toEqual({ error: 'Invalid share amount' })
  })

  it('404s when the user has no portfolio', async () => {
    const fake = setupDb({ select: [] })
    const res = await POST(jsonRequest(url, 'POST', order()))
    expect(res.status).toBe(404)
    expect(fake.calls.insert).toBeUndefined()
  })

  it('refuses a buy that exceeds available cash and writes nothing', async () => {
    const fake = setupDb({ select: [{ cash: 999.99 }] })
    const res = await POST(jsonRequest(url, 'POST', order()))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Insufficient funds' })
    expect(fake.calls.insert).toBeUndefined()
    expect(fake.calls.update).toBeUndefined()
  })

  it('allows a buy that exactly uses all cash', async () => {
    setupDb({ select: (i) => (i === 0 ? [{ cash: 1000 }] : []) })
    expect((await POST(jsonRequest(url, 'POST', order()))).status).toBe(200)
  })
})

describe('POST /api/user/trades execution', () => {
  it('records the trade, debits cash and opens a new long position on a buy', async () => {
    const fake = setupDb({ select: (i) => (i === 0 ? [{ cash: 5000 }] : []) })
    const res = await POST(jsonRequest(url, 'POST', order()))
    const body = await res.json()

    expect(body.success).toBe(true)
    expect(body.data).toMatchObject({ symbol: 'AAPL', action: 'buy', shares: 10, price: 100, total: 1000 })
    expect(typeof body.data.tradeId).toBe('string')

    const [tradeRow] = fake.calls.values[0] as any[]
    expect(tradeRow).toMatchObject({ userId: 'u1', asset: 'AAPL', action: 'buy', price: 100, size: 10, strategy: 'manual', pnl: null })
    expect(tradeRow.id).toBe(body.data.tradeId)

    const [cashUpdate] = fake.calls.set[0] as any[]
    expect(cashUpdate.cash).toBe(4000)

    const [position] = fake.calls.values[1] as any[]
    expect(position).toMatchObject({ asset: 'AAPL', size: 10, entryPrice: 100, currentPrice: 100, openedBy: 'user', closedAt: null })
  })

  it('credits cash and opens a negative-size position on a short', async () => {
    const fake = setupDb({ select: (i) => (i === 0 ? [{ cash: 100 }] : []) })
    const res = await POST(jsonRequest(url, 'POST', order({ action: 'short', shares: 5, price: 20 })))
    expect(res.status).toBe(200)
    expect((fake.calls.set[0] as any[])[0].cash).toBe(200)
    expect((fake.calls.values[1] as any[])[0].size).toBe(-5)
  })

  it('does not check cash for a short, so a user with none can still open one', async () => {
    setupDb({ select: (i) => (i === 0 ? [{ cash: 0 }] : []) })
    expect((await POST(jsonRequest(url, 'POST', order({ action: 'short' })))).status).toBe(200)
  })

  it('updates an existing position instead of inserting a new one', async () => {
    const fake = setupDb({
      select: (i) => (i === 0 ? [{ cash: 5000 }] : [{ id: 'pos-1', size: 10, entryPrice: 50 }]),
    })
    const res = await POST(jsonRequest(url, 'POST', order({ shares: 10, price: 100 })))
    expect(res.status).toBe(200)
    expect(fake.calls.values).toHaveLength(1)
    const positionUpdate = (fake.calls.set[1] as any[])[0]
    expect(positionUpdate).toMatchObject({ size: 20, entryPrice: 75, currentPrice: 100 })
  })

  it('reduces the size of an existing position on a sell', async () => {
    const fake = setupDb({
      select: (i) => (i === 0 ? [{ cash: 0 }] : [{ id: 'pos-1', size: 10, entryPrice: 50 }]),
    })
    await POST(jsonRequest(url, 'POST', order({ action: 'sell', shares: 4, price: 60 })))
    expect((fake.calls.set[0] as any[])[0].cash).toBe(240)
    expect((fake.calls.set[1] as any[])[0].size).toBe(6)
  })

  it('answers 500 with the error message if a write fails', async () => {
    Object.assign(db as object, {
      select: () => { throw new Error('db down') },
    })
    const res = await POST(jsonRequest(url, 'POST', order()))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'db down' })
  })
})

describe('GET /api/user/trades', () => {
  it('requires a signed-in user', async () => {
    getSession.mockResolvedValue(null)
    setupDb({})
    expect((await GET(jsonRequest(url, 'GET'))).status).toBe(401)
  })

  it('returns the user trade history', async () => {
    setupDb({ select: [{ id: 't1' }, { id: 't2' }] })
    expect(await (await GET(jsonRequest(url, 'GET'))).json()).toEqual({ success: true, data: [{ id: 't1' }, { id: 't2' }] })
  })

  it('answers 500 when the query fails', async () => {
    Object.assign(db as object, { select: () => { throw new Error('boom') } })
    const res = await GET(jsonRequest(url, 'GET'))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'boom' })
  })
})
