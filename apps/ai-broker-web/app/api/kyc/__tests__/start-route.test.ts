/**
 * @fileoverview Route tests for /api/kyc/start: starting or resubmitting a
 * Didit verification session and reading the current KYC status.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const findFirst = vi.hoisted(() => vi.fn())
const where = vi.hoisted(() => vi.fn())
const set = vi.hoisted(() => vi.fn())
const post = vi.hoisted(() => vi.fn())

vi.mock('@/lib/db', () => ({
  db: { query: { users: { findFirst } }, update: vi.fn(() => ({ set })) },
}))
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession: vi.fn() } } }))
vi.mock('axios', () => ({ default: { post } }))

import { db } from '@/lib/db'
import { auth } from '@/lib/auth'
import { GET, POST } from '../start/route'

const getSession = auth.api.getSession as unknown as ReturnType<typeof vi.fn>
const req = (method: string) => new NextRequest('http://localhost/api/kyc/start', { method })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('DIDIT_API_KEY', 'key')
  vi.stubEnv('DIDIT_WORKFLOW_ID', 'wf')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  getSession.mockResolvedValue({ user: { id: 'u1' } })
  findFirst.mockResolvedValue({ id: 'u1', email: 'u@example.com', kycStatus: 'not_started', kycSessionId: null })
  set.mockReturnValue({ where })
  where.mockResolvedValue(undefined)
  post.mockResolvedValue({ data: { id: 'sess-1', url: 'https://verify.didit.me/sess-1' } })
})

describe('POST /api/kyc/start', () => {
  it('requires a signed-in user', async () => {
    getSession.mockResolvedValue(null)
    expect((await POST(req('POST'))).status).toBe(401)
    expect(post).not.toHaveBeenCalled()
  })

  it('404s for a session whose user row is gone', async () => {
    findFirst.mockResolvedValue(undefined)
    expect((await POST(req('POST'))).status).toBe(404)
  })

  it('refuses when KYC is already approved', async () => {
    findFirst.mockResolvedValue({ id: 'u1', kycStatus: 'approved' })
    const res = await POST(req('POST'))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/already approved/)
    expect(post).not.toHaveBeenCalled()
  })

  it('fails with 500 when the Didit credentials are not configured', async () => {
    vi.stubEnv('DIDIT_WORKFLOW_ID', '')
    const res = await POST(req('POST'))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'KYC service not configured' })
    expect(post).not.toHaveBeenCalled()
  })

  it('creates a Didit session tagged with the user id and stores it as pending', async () => {
    const res = await POST(req('POST'))
    expect(await res.json()).toEqual({ success: true, sessionId: 'sess-1', url: 'https://verify.didit.me/sess-1' })

    const [url, body, config] = post.mock.calls[0]
    expect(url).toBe('https://verification.didit.me/v2/session/')
    expect(body).toEqual({ workflow_id: 'wf', vendor_data: 'u1', external_id: 'u1', metadata: { email: 'u@example.com' } })
    expect(config.headers['X-Api-Key']).toBe('key')

    expect(db.update).toHaveBeenCalled()
    expect(set.mock.calls[0][0]).toMatchObject({ kycSessionId: 'sess-1', kycStatus: 'pending' })
  })

  it.each(['rejected', 'abandoned', 'expired', 'pending'])('lets a user in status %s start a new session', async (kycStatus) => {
    findFirst.mockResolvedValue({ id: 'u1', email: 'e', kycStatus, kycSessionId: 'old' })
    const res = await POST(req('POST'))
    expect(res.status).toBe(200)
    expect(set.mock.calls[0][0].kycSessionId).toBe('sess-1')
  })

  it('forwards Didit API errors with their status and details', async () => {
    post.mockRejectedValue({ response: { status: 429, data: { detail: 'rate limited' } } })
    const res = await POST(req('POST'))
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: 'Failed to create KYC session', details: { detail: 'rate limited' } })
    expect(db.update).not.toHaveBeenCalled()
  })

  it('defaults a Didit error without a status to 500', async () => {
    post.mockRejectedValue({ response: { data: { detail: 'x' } } })
    expect((await POST(req('POST'))).status).toBe(500)
  })

  it('answers a generic 500 for non-HTTP failures', async () => {
    post.mockRejectedValue(new Error('network'))
    const res = await POST(req('POST'))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Failed to create KYC session' })
  })
})

describe('GET /api/kyc/start', () => {
  it('requires a signed-in user and an existing user row', async () => {
    getSession.mockResolvedValue(null)
    expect((await GET(req('GET'))).status).toBe(401)
    getSession.mockResolvedValue({ user: { id: 'u1' } })
    findFirst.mockResolvedValue(undefined)
    expect((await GET(req('GET'))).status).toBe(404)
  })

  it('reports not_started with resubmission allowed when no status is stored', async () => {
    findFirst.mockResolvedValue({ kycStatus: null, kycVerifiedAt: null })
    expect(await (await GET(req('GET'))).json()).toEqual({ status: 'not_started', verifiedAt: null, canResubmit: true })
  })

  it('reports an approved user as not resubmittable, with the verification time', async () => {
    findFirst.mockResolvedValue({ kycStatus: 'approved', kycVerifiedAt: '2024-01-01T00:00:00.000Z' })
    expect(await (await GET(req('GET'))).json()).toEqual({
      status: 'approved', verifiedAt: '2024-01-01T00:00:00.000Z', canResubmit: false,
    })
  })

  it.each([['in_review', false], ['pending', false], ['rejected', true], ['expired', true]])(
    'canResubmit for %s is %s',
    async (kycStatus, canResubmit) => {
      findFirst.mockResolvedValue({ kycStatus, kycVerifiedAt: null })
      expect((await (await GET(req('GET'))).json()).canResubmit).toBe(canResubmit)
    },
  )

  it('answers 500 when the lookup throws', async () => {
    findFirst.mockRejectedValue(new Error('db'))
    expect((await GET(req('GET'))).status).toBe(500)
  })
})
