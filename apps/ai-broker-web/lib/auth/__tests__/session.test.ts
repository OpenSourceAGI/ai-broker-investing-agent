/**
 * @fileoverview Tests for the session helpers: null on failure, throwing
 * variants for protected routes, and user-id extraction.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const getSessionApi = vi.hoisted(() => vi.fn())
const headersFn = vi.hoisted(() => vi.fn())

vi.mock('../index', () => ({ auth: { api: { getSession: getSessionApi } } }))
vi.mock('next/headers', () => ({ headers: headersFn }))

import { getSession, requireSession, getUserId, requireUserId } from '../session'

const session = { session: { id: 's', userId: 'u1', expiresAt: new Date() }, user: { id: 'u1', name: 'N', email: 'e@x.io' } }

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  headersFn.mockResolvedValue(new Headers({ cookie: 'a=b' }))
})

describe('getSession', () => {
  it('passes the request headers to better-auth and returns the session', async () => {
    getSessionApi.mockResolvedValue(session)
    await expect(getSession()).resolves.toBe(session)
    expect(getSessionApi.mock.calls[0][0].headers.get('cookie')).toBe('a=b')
  })

  it('returns null when unauthenticated', async () => {
    getSessionApi.mockResolvedValue(undefined)
    await expect(getSession()).resolves.toBeNull()
  })

  it('returns null (and logs) when better-auth throws', async () => {
    getSessionApi.mockRejectedValue(new Error('db'))
    await expect(getSession()).resolves.toBeNull()
    expect(console.error).toHaveBeenCalled()
  })

  it('returns null when reading headers fails outside a request scope', async () => {
    headersFn.mockRejectedValue(new Error('outside request scope'))
    await expect(getSession()).resolves.toBeNull()
  })
})

describe('requireSession', () => {
  it('returns the session when present', async () => {
    getSessionApi.mockResolvedValue(session)
    await expect(requireSession()).resolves.toBe(session)
  })

  it('throws Unauthorized when absent', async () => {
    getSessionApi.mockResolvedValue(null)
    await expect(requireSession()).rejects.toThrow('Unauthorized')
  })
})

describe('getUserId / requireUserId', () => {
  it('return the user id', async () => {
    getSessionApi.mockResolvedValue(session)
    await expect(getUserId()).resolves.toBe('u1')
    await expect(requireUserId()).resolves.toBe('u1')
  })

  it('getUserId returns null and requireUserId throws without a session', async () => {
    getSessionApi.mockResolvedValue(null)
    await expect(getUserId()).resolves.toBeNull()
    await expect(requireUserId()).rejects.toThrow('Unauthorized')
  })

  it('getUserId returns null for a session without a user id', async () => {
    getSessionApi.mockResolvedValue({ session: {}, user: {} })
    await expect(getUserId()).resolves.toBeNull()
  })
})
