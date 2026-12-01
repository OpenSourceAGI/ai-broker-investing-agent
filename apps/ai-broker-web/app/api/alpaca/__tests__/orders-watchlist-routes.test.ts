/**
 * @fileoverview Route tests for /api/alpaca/orders and /api/alpaca/watchlist.
 * Both resolve the signed-in user's stored Alpaca keys, build a client, and
 * forward the call; the tests pin the auth/config guards and the argument
 * forwarding, since these routes place and cancel real orders.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/db', () => ({ db: {} }))
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession: vi.fn() } } }))
vi.mock('@/lib/alpaca/client', () => ({ createAlpacaClient: vi.fn() }))

import { db } from '@/lib/db'
import { auth } from '@/lib/auth'
import { createAlpacaClient } from '@/lib/alpaca/client'
import { createFakeDb, jsonRequest } from '../../__tests__/helpers/fake-db'
import * as orders from '../orders/route'
import * as watchlist from '../watchlist/route'

const getSession = auth.api.getSession as unknown as ReturnType<typeof vi.fn>
const makeClient = createAlpacaClient as unknown as ReturnType<typeof vi.fn>

const client = {
  getOrders: vi.fn(),
  createOrder: vi.fn(),
  cancelOrder: vi.fn(),
  cancelAllOrders: vi.fn(),
  getWatchlist: vi.fn(),
  getWatchlists: vi.fn(),
  addWatchlist: vi.fn(),
  updateWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  deleteFromWatchlist: vi.fn(),
  deleteWatchlist: vi.fn(),
}

const keyedUser = { id: 'u1', alpacaKeyId: 'KEY', alpacaSecretKey: 'SECRET', alpacaPaper: true }

function useUser(user: Record<string, unknown> | null = keyedUser) {
  Object.assign(db as object, createFakeDb({ select: user ? [user] : [] }))
}

const ordersUrl = (qs = '') => `http://localhost/api/alpaca/orders${qs}`
const watchlistUrl = (qs = '') => `http://localhost/api/alpaca/watchlist${qs}`

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  getSession.mockResolvedValue({ user: { id: 'u1' } })
  makeClient.mockReturnValue(client)
  useUser()
})

const handlers = [
  ['orders GET', () => orders.GET(jsonRequest(ordersUrl(), 'GET'))],
  ['orders POST', () => orders.POST(jsonRequest(ordersUrl(), 'POST', { symbol: 'AAPL' }))],
  ['orders DELETE', () => orders.DELETE(jsonRequest(ordersUrl(), 'DELETE'))],
  ['watchlist GET', () => watchlist.GET(jsonRequest(watchlistUrl(), 'GET'))],
  ['watchlist POST', () => watchlist.POST(jsonRequest(watchlistUrl(), 'POST', { name: 'n' }))],
  ['watchlist PUT', () => watchlist.PUT(jsonRequest(watchlistUrl(), 'PUT', { id: '1' }))],
  ['watchlist DELETE', () => watchlist.DELETE(jsonRequest(watchlistUrl('?id=1'), 'DELETE'))],
] as const

describe.each(handlers)('%s guards', (_name, call) => {
  it('rejects unauthenticated requests before touching Alpaca', async () => {
    getSession.mockResolvedValue(null)
    expect((await call()).status).toBe(401)
    expect(makeClient).not.toHaveBeenCalled()
  })

  it('answers 400 when the user has not stored Alpaca keys', async () => {
    useUser({ id: 'u1', alpacaKeyId: null, alpacaSecretKey: null })
    const res = await call()
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Alpaca API keys not configured' })
    expect(makeClient).not.toHaveBeenCalled()
  })

  it('answers 400 when the user row is missing', async () => {
    useUser(null)
    expect((await call()).status).toBe(400)
  })
})

describe('client construction', () => {
  it('uses the stored keys and defaults to paper trading when the flag is null', async () => {
    useUser({ ...keyedUser, alpacaPaper: null })
    client.getOrders.mockResolvedValue([])
    await orders.GET(jsonRequest(ordersUrl(), 'GET'))
    expect(makeClient).toHaveBeenCalledWith({ keyId: 'KEY', secretKey: 'SECRET', paper: true })
  })

  it('respects an explicit live-trading flag', async () => {
    useUser({ ...keyedUser, alpacaPaper: false })
    client.getOrders.mockResolvedValue([])
    await orders.GET(jsonRequest(ordersUrl(), 'GET'))
    expect(makeClient).toHaveBeenCalledWith({ keyId: 'KEY', secretKey: 'SECRET', paper: false })
  })
})

describe('GET /api/alpaca/orders', () => {
  it('defaults to all orders, limit 50, newest first', async () => {
    client.getOrders.mockResolvedValue([{ id: 'o1' }])
    const res = await orders.GET(jsonRequest(ordersUrl(), 'GET'))
    expect(await res.json()).toEqual({ success: true, orders: [{ id: 'o1' }] })
    expect(client.getOrders).toHaveBeenCalledWith({ status: 'all', limit: 50, direction: 'desc' })
  })

  it('passes the status and limit query params and falls back to 50 for a non-numeric limit', async () => {
    client.getOrders.mockResolvedValue([])
    await orders.GET(jsonRequest(ordersUrl('?status=open&limit=5'), 'GET'))
    expect(client.getOrders).toHaveBeenLastCalledWith({ status: 'open', limit: 5, direction: 'desc' })
    await orders.GET(jsonRequest(ordersUrl('?limit=abc'), 'GET'))
    expect(client.getOrders).toHaveBeenLastCalledWith({ status: 'all', limit: 50, direction: 'desc' })
  })

  it('surfaces upstream failures as 500 with the message', async () => {
    client.getOrders.mockRejectedValue(new Error('alpaca down'))
    const res = await orders.GET(jsonRequest(ordersUrl(), 'GET'))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Failed to fetch orders', details: 'alpaca down' })
  })

  it('reports "Unknown error" for non-Error rejections', async () => {
    client.getOrders.mockRejectedValue('boom')
    expect((await (await orders.GET(jsonRequest(ordersUrl(), 'GET'))).json()).details).toBe('Unknown error')
  })
})

describe('POST /api/alpaca/orders', () => {
  it('forwards the order fields and defaults time_in_force to day', async () => {
    client.createOrder.mockResolvedValue({ id: 'o1', status: 'accepted' })
    const res = await orders.POST(
      jsonRequest(ordersUrl(), 'POST', { symbol: 'AAPL', qty: 2, side: 'buy', type: 'limit', limit_price: 150, extra: 'ignored' }),
    )
    expect(await res.json()).toEqual({ success: true, order: { id: 'o1', status: 'accepted' } })
    expect(client.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ symbol: 'AAPL', qty: 2, side: 'buy', type: 'limit', limit_price: 150, time_in_force: 'day' }),
    )
    expect(client.createOrder.mock.calls[0][0]).not.toHaveProperty('extra')
  })

  it('keeps an explicit time_in_force and supports bracket orders', async () => {
    client.createOrder.mockResolvedValue({ id: 'o2' })
    await orders.POST(
      jsonRequest(ordersUrl(), 'POST', {
        symbol: 'AAPL', notional: 100, side: 'buy', type: 'market', time_in_force: 'gtc',
        order_class: 'bracket', take_profit: { limit_price: 200 }, stop_loss: { stop_price: 90 },
      }),
    )
    expect(client.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        time_in_force: 'gtc', notional: 100, order_class: 'bracket',
        take_profit: { limit_price: 200 }, stop_loss: { stop_price: 90 },
      }),
    )
  })

  it('returns 500 with the Alpaca message when the order is rejected', async () => {
    client.createOrder.mockRejectedValue(new Error('insufficient buying power'))
    const res = await orders.POST(jsonRequest(ordersUrl(), 'POST', { symbol: 'AAPL' }))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Failed to create order', details: 'insufficient buying power' })
  })

  it('returns 500 for an unparsable body', async () => {
    const res = await orders.POST(
      new Request(ordersUrl(), { method: 'POST', body: 'nope' }) as any,
    )
    expect(res.status).toBe(500)
    expect(client.createOrder).not.toHaveBeenCalled()
  })
})

describe('DELETE /api/alpaca/orders', () => {
  it('cancels one order when an id is given', async () => {
    const res = await orders.DELETE(jsonRequest(ordersUrl('?id=abc'), 'DELETE'))
    expect(client.cancelOrder).toHaveBeenCalledWith('abc')
    expect(client.cancelAllOrders).not.toHaveBeenCalled()
    expect((await res.json()).message).toBe('Order abc cancelled')
  })

  it('cancels every order when no id is given', async () => {
    const res = await orders.DELETE(jsonRequest(ordersUrl(), 'DELETE'))
    expect(client.cancelAllOrders).toHaveBeenCalled()
    expect(client.cancelOrder).not.toHaveBeenCalled()
    expect((await res.json()).message).toBe('All orders cancelled')
  })

  it('reports cancellation failures', async () => {
    client.cancelOrder.mockRejectedValue(new Error('too late'))
    const res = await orders.DELETE(jsonRequest(ordersUrl('?id=abc'), 'DELETE'))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Failed to cancel order', details: 'too late' })
  })
})

describe('/api/alpaca/watchlist', () => {
  it('GET returns one watchlist by id, or all of them', async () => {
    client.getWatchlist.mockResolvedValue({ id: 'w1' })
    client.getWatchlists.mockResolvedValue([{ id: 'w1' }, { id: 'w2' }])
    expect(await (await watchlist.GET(jsonRequest(watchlistUrl('?id=w1'), 'GET'))).json()).toEqual({
      success: true, watchlist: { id: 'w1' },
    })
    expect(client.getWatchlist).toHaveBeenCalledWith('w1')
    expect((await (await watchlist.GET(jsonRequest(watchlistUrl(), 'GET'))).json()).watchlists).toHaveLength(2)
  })

  it('GET reports upstream failures', async () => {
    client.getWatchlists.mockRejectedValue(new Error('nope'))
    const res = await watchlist.GET(jsonRequest(watchlistUrl(), 'GET'))
    expect(res.status).toBe(500)
    expect((await res.json()).details).toBe('nope')
  })

  it('POST creates a watchlist, defaulting symbols to an empty list', async () => {
    client.addWatchlist.mockResolvedValue({ id: 'new' })
    await watchlist.POST(jsonRequest(watchlistUrl(), 'POST', { name: 'Tech', symbols: ['AAPL'] }))
    expect(client.addWatchlist).toHaveBeenLastCalledWith('Tech', ['AAPL'])
    await watchlist.POST(jsonRequest(watchlistUrl(), 'POST', { name: 'Empty' }))
    expect(client.addWatchlist).toHaveBeenLastCalledWith('Empty', [])
  })

  it('POST reports failures', async () => {
    client.addWatchlist.mockRejectedValue(new Error('dup'))
    const res = await watchlist.POST(jsonRequest(watchlistUrl(), 'POST', { name: 'Tech' }))
    expect(res.status).toBe(500)
    expect((await res.json()).error).toBe('Failed to create watchlist')
  })

  it('PUT adds a single symbol when addSymbol is given, otherwise updates the list', async () => {
    client.addToWatchlist.mockResolvedValue({ id: 'w1' })
    client.updateWatchlist.mockResolvedValue({ id: 'w1' })
    await watchlist.PUT(jsonRequest(watchlistUrl(), 'PUT', { id: 'w1', addSymbol: 'MSFT' }))
    expect(client.addToWatchlist).toHaveBeenCalledWith('w1', 'MSFT')
    expect(client.updateWatchlist).not.toHaveBeenCalled()

    const res = await watchlist.PUT(jsonRequest(watchlistUrl(), 'PUT', { id: 'w1', name: 'Tech', symbols: ['AAPL'] }))
    expect(client.updateWatchlist).toHaveBeenCalledTimes(1)
    expect((await res.json()).success).toBe(true)
  })

  it('PUT reports failures', async () => {
    client.addToWatchlist.mockRejectedValue(new Error('x'))
    const res = await watchlist.PUT(jsonRequest(watchlistUrl(), 'PUT', { id: 'w1', addSymbol: 'MSFT' }))
    expect(res.status).toBe(500)
    expect((await res.json()).error).toBe('Failed to update watchlist')
  })

  it('DELETE requires a watchlist id', async () => {
    const res = await watchlist.DELETE(jsonRequest(watchlistUrl(), 'DELETE'))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Watchlist ID required' })
  })

  it('DELETE removes one symbol or the whole watchlist', async () => {
    const one = await watchlist.DELETE(jsonRequest(watchlistUrl('?id=w1&symbol=AAPL'), 'DELETE'))
    expect(client.deleteFromWatchlist).toHaveBeenCalledWith('w1', 'AAPL')
    expect((await one.json()).message).toBe('Symbol AAPL removed from watchlist')

    const all = await watchlist.DELETE(jsonRequest(watchlistUrl('?id=w1'), 'DELETE'))
    expect(client.deleteWatchlist).toHaveBeenCalledWith('w1')
    expect((await all.json()).message).toBe('Watchlist deleted')
  })

  it('DELETE reports failures', async () => {
    client.deleteWatchlist.mockRejectedValue(new Error('x'))
    const res = await watchlist.DELETE(jsonRequest(watchlistUrl('?id=w1'), 'DELETE'))
    expect(res.status).toBe(500)
    expect((await res.json()).error).toBe('Failed to delete watchlist')
  })
})
