/**
 * @fileoverview Polymarket data-api v2 leaderboard: snake_case params, cursor
 * paging, normalized rows, and 429 retries. v1 offset/upper-case enums were
 * retired and every sync against them returned 410.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  LEADERBOARD_PAGE_LIMIT,
  LEADERBOARD_MAX_ROWS,
  buildLeaderboardUrl,
  fetchLeaderboard,
  fetchLeaderboardPage,
  fetchLeaderboardPages,
  normalizeLeaderboardEntry,
} from 'investing-prediction'

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })

const params = (url: URL) => Object.fromEntries(url.searchParams.entries())

const v2Page = (rows: unknown[], next: string | null = null, hasMore = Boolean(next)) => ({
  data: rows,
  pagination: { limit: rows.length, offset: 0, has_more: hasMore, next_cursor: next },
})

describe('buildLeaderboardUrl', () => {
  it('targets the v2 leaderboard with snake_case defaults', () => {
    const url = buildLeaderboardUrl()
    expect(url.origin + url.pathname).toBe('https://data-api.polymarket.com/v2/leaderboard')
    expect(params(url)).toEqual({
      time_period: 'all',
      sort_by: 'VOLUME',
      limit: '20',
      category: 'overall',
    })
  })

  it.each([
    ['all', 'all'],
    ['1d', 'day'],
    ['7d', 'week'],
    ['30d', 'month'],
    ['WEEK', 'week'],
    ['decade', 'all'],
  ])('maps timePeriod %s to %s', (input, expected) => {
    expect(buildLeaderboardUrl({ timePeriod: input }).searchParams.get('time_period')).toBe(expected)
  })

  it('lower-cases the category', () => {
    expect(buildLeaderboardUrl({ category: 'Politics' }).searchParams.get('category')).toBe('politics')
    expect(buildLeaderboardUrl({ category: 'CRYPTO' }).searchParams.get('category')).toBe('crypto')
  })

  it('clamps limit to what v2 accepts', () => {
    expect(buildLeaderboardUrl({ limit: 5000 }).searchParams.get('limit')).toBe(String(LEADERBOARD_PAGE_LIMIT))
    expect(buildLeaderboardUrl({ limit: 0 }).searchParams.get('limit')).toBe('1')
    expect(buildLeaderboardUrl({ limit: Number.NaN }).searchParams.get('limit')).toBe('1')
  })

  it('maps VOL/VOLUME to VOLUME and PNL to PNL', () => {
    expect(buildLeaderboardUrl({ orderBy: 'PNL' }).searchParams.get('sort_by')).toBe('PNL')
    expect(buildLeaderboardUrl({ orderBy: 'VOL' }).searchParams.get('sort_by')).toBe('VOLUME')
    expect(buildLeaderboardUrl({ orderBy: 'VOLUME' }).searchParams.get('sort_by')).toBe('VOLUME')
  })

  it('sends only the cursor when resuming a page walk', () => {
    const url = buildLeaderboardUrl({ cursor: 'abc', timePeriod: 'day', orderBy: 'PNL', limit: 50 })
    expect(params(url)).toEqual({ cursor: 'abc' })
  })
})

describe('normalizeLeaderboardEntry', () => {
  it('maps v2 snake_case fields', () => {
    expect(
      normalizeLeaderboardEntry({
        rank: 1,
        user_id: '0xabc',
        user_name: 'Theo',
        x_username: 'theo',
        verified: true,
        profile_image: 'https://img',
        volume: 10,
        pnl: 20,
      }),
    ).toEqual({
      proxyWallet: '0xabc',
      rank: 1,
      userName: 'Theo',
      xUsername: 'theo',
      verifiedBadge: true,
      profileImage: 'https://img',
      vol: 10,
      pnl: 20,
    })
  })

  it('accepts legacy camelCase rows and skips entries without a wallet', () => {
    expect(normalizeLeaderboardEntry({ proxyWallet: '0x1', rank: '3', vol: 1, pnl: 2 })?.rank).toBe(3)
    expect(normalizeLeaderboardEntry({ rank: 1 })).toBeNull()
    expect(normalizeLeaderboardEntry(null)).toBeNull()
  })
})

describe('fetchLeaderboard', () => {
  it('returns normalized rows from the v2 envelope', async () => {
    fetchMock.mockResolvedValue(
      json(v2Page([{ rank: 1, user_id: '0x1', user_name: 'A', volume: 9, pnl: 8 }])),
    )
    expect(await fetchLeaderboard({ limit: 5, orderBy: 'PNL' })).toEqual([
      {
        proxyWallet: '0x1',
        rank: 1,
        userName: 'A',
        xUsername: null,
        verifiedBadge: false,
        profileImage: null,
        vol: 9,
        pnl: 8,
      },
    ])
    const [url, init] = fetchMock.mock.calls[0]
    expect((url as URL).searchParams.get('limit')).toBe('5')
    expect((url as URL).searchParams.get('sort_by')).toBe('PNL')
    expect((init as RequestInit).headers).toMatchObject({ accept: 'application/json' })
  })

  it('throws with the status and API error on failure', async () => {
    fetchMock.mockResolvedValue(json({ error: 'Data API v1 has been retired' }, 410))
    await expect(fetchLeaderboard()).rejects.toThrow(/leaderboard fetch failed: 410.*retired/)
  })

  it('treats a non-array / empty data body as no rows', async () => {
    fetchMock.mockResolvedValue(json({ error: 'nope' }))
    expect(await fetchLeaderboard()).toEqual([])
    fetchMock.mockResolvedValue(json({ data: null }))
    expect(await fetchLeaderboard()).toEqual([])
  })

  it('retries on 429 using Retry-After before succeeding', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ error: 'slow down' }, 429, { 'Retry-After': '0' }))
      .mockResolvedValueOnce(json(v2Page([{ rank: 1, user_id: '0x9' }])))
    expect(await fetchLeaderboard()).toEqual([
      expect.objectContaining({ proxyWallet: '0x9', rank: 1 }),
    ])
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('gives up after repeated 429s', async () => {
    fetchMock.mockResolvedValue(json({ error: 'rate limited' }, 429, { 'Retry-After': '0' }))
    await expect(fetchLeaderboard()).rejects.toThrow(/rate limited after 4 attempts/)
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })
})

describe('fetchLeaderboardPages', () => {
  const rows = (start: number, n: number) =>
    Array.from({ length: n }, (_, i) => ({ rank: start + i, user_id: `0x${start + i}` }))

  it('walks cursor pages until the limit is met', async () => {
    fetchMock
      .mockResolvedValueOnce(json(v2Page(rows(1, 2), 'cur-2')))
      .mockResolvedValueOnce(json(v2Page(rows(3, 2), 'cur-4')))
      .mockResolvedValueOnce(json(v2Page(rows(5, 1), null, false)))
    const result = await fetchLeaderboardPages({ limit: 5, orderBy: 'PNL' })
    expect(result.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5])
    expect(fetchMock.mock.calls.map(([url]) => params(url as URL))).toEqual([
      { time_period: 'all', sort_by: 'PNL', limit: '5', category: 'overall' },
      { cursor: 'cur-2' },
      { cursor: 'cur-4' },
    ])
  })

  it('stops at an empty page', async () => {
    fetchMock.mockResolvedValueOnce(json(v2Page([])))
    expect(await fetchLeaderboardPages({ limit: 100 })).toEqual([])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('stops when has_more is false even if a cursor string is present', async () => {
    fetchMock.mockResolvedValueOnce(json(v2Page(rows(1, 2), 'stale', false)))
    expect(await fetchLeaderboardPages({ limit: 100 })).toHaveLength(2)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('never asks for more than the soft row cap', async () => {
    fetchMock.mockImplementation(async () => json(v2Page(rows(1, LEADERBOARD_PAGE_LIMIT), 'more')))
    const result = await fetchLeaderboardPages({ limit: 50_000 })
    expect(result.length).toBe(LEADERBOARD_MAX_ROWS)
  })

  it('exposes page metadata from fetchLeaderboardPage', async () => {
    fetchMock.mockResolvedValueOnce(json(v2Page(rows(1, 1), 'next')))
    const page = await fetchLeaderboardPage({ limit: 1 })
    expect(page.hasMore).toBe(true)
    expect(page.nextCursor).toBe('next')
    expect(page.entries[0].proxyWallet).toBe('0x1')
  })
})
