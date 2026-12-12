/**
 * @fileoverview Tests for the Didit webhook handler: HMAC signature and replay
 * protection, event routing, status mapping, and the guards that stop stale or
 * out-of-order events from corrupting a user's KYC state.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import crypto from 'crypto'
import { NextRequest } from 'next/server'

const findFirst = vi.hoisted(() => vi.fn())
const set = vi.hoisted(() => vi.fn())
const where = vi.hoisted(() => vi.fn())

vi.mock('@/lib/db', () => ({
  db: {
    query: { users: { findFirst } },
    update: vi.fn(() => ({ set })),
  },
}))

import { db } from '@/lib/db'
import {
  handleDiditWebhook,
  diditWebhookHealthcheck,
  RESUBMITTABLE_KYC_STATUSES,
} from '../didit-webhook'

const SECRET = 'whsec_test'

function sign(body: string, secret = SECRET) {
  return crypto.createHmac('sha256', secret).update(body).digest('hex')
}

function webhook(payload: unknown, headers: Record<string, string> = {}, raw?: string) {
  const body = raw ?? JSON.stringify(payload)
  return new NextRequest('http://localhost/api/kyc/webhook', {
    method: 'POST',
    body,
    headers: { 'x-signature': sign(body), ...headers },
  })
}

const session = (over: Record<string, unknown> = {}) => ({
  webhook_type: 'status.updated',
  session_id: 'sess-1',
  status: 'Approved',
  vendor_data: 'user-1',
  ...over,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('DIDIT_WEBHOOK_SECRET', SECRET)
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  set.mockReturnValue({ where })
  where.mockResolvedValue(undefined)
  findFirst.mockResolvedValue({ id: 'user-1', kycStatus: 'pending', kycSessionId: 'sess-1' })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('signature verification', () => {
  it('rejects when the secret is not configured', async () => {
    vi.stubEnv('DIDIT_WEBHOOK_SECRET', '')
    const res = await handleDiditWebhook(webhook(session()))
    expect(res.status).toBe(401)
    expect(findFirst).not.toHaveBeenCalled()
  })

  it('rejects a request with no signature header', async () => {
    const req = new NextRequest('http://localhost/api/kyc/webhook', { method: 'POST', body: '{}' })
    expect((await handleDiditWebhook(req)).status).toBe(401)
  })

  it('rejects a signature made with the wrong secret or over a different body', async () => {
    const body = JSON.stringify(session())
    expect((await handleDiditWebhook(webhook(null, { 'x-signature': sign(body, 'other') }, body))).status).toBe(401)
    expect((await handleDiditWebhook(webhook(null, { 'x-signature': sign('{}') }, body))).status).toBe(401)
    expect((await handleDiditWebhook(webhook(null, { 'x-signature': 'short' }, body))).status).toBe(401)
  })

  it('accepts the legacy X-Didit-Signature header', async () => {
    const body = JSON.stringify(session())
    const req = new NextRequest('http://localhost/api/kyc/webhook', {
      method: 'POST',
      body,
      headers: { 'x-didit-signature': sign(body) },
    })
    expect((await handleDiditWebhook(req)).status).toBe(200)
  })

  it('enforces a 5 minute timestamp tolerance to block replays', async () => {
    vi.useFakeTimers().setSystemTime(new Date('2024-06-01T12:00:00Z'))
    const now = Math.floor(Date.now() / 1000)

    expect((await handleDiditWebhook(webhook(session(), { 'x-timestamp': String(now - 299) }))).status).toBe(200)
    expect((await handleDiditWebhook(webhook(session(), { 'x-timestamp': String(now - 301) }))).status).toBe(401)
    expect((await handleDiditWebhook(webhook(session(), { 'x-timestamp': String(now + 301) }))).status).toBe(401)
    expect((await handleDiditWebhook(webhook(session(), { 'x-timestamp': 'garbage' }))).status).toBe(401)
  })
})

describe('event routing', () => {
  it('acknowledges events that carry no session status without touching the database', async () => {
    const res = await handleDiditWebhook(webhook({ webhook_type: 'transaction.created' }))
    expect(res.status).toBe(200)
    expect((await res.json()).message).toContain('transaction.created acknowledged')
    expect(findFirst).not.toHaveBeenCalled()
    expect(db.update).not.toHaveBeenCalled()
  })

  it('falls back through type and event fields for the event name', async () => {
    const res = await handleDiditWebhook(webhook({ event: 'activity.created' }))
    expect((await res.json()).message).toContain('activity.created acknowledged')
    const res2 = await handleDiditWebhook(webhook({}))
    expect((await res2.json()).message).toContain('unknown acknowledged')
  })

  it('supports the legacy nested payload with external_id', async () => {
    findFirst.mockResolvedValueOnce({ id: 'user-9', kycStatus: 'pending', kycSessionId: null })
    const res = await handleDiditWebhook(
      webhook({ type: 'status.updated', data: { session_id: 's9', status: 'Declined', external_id: 'user-9' } }),
    )
    expect(await res.json()).toMatchObject({ userId: 'user-9', status: 'rejected', canResubmit: true })
  })
})

describe('user lookup', () => {
  it('falls back to the stored session id when vendor_data matches nobody', async () => {
    findFirst
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ id: 'user-2', kycStatus: 'pending', kycSessionId: 'sess-1' })
    const res = await handleDiditWebhook(webhook(session()))
    expect(findFirst).toHaveBeenCalledTimes(2)
    expect((await res.json()).userId).toBe('user-2')
  })

  it('looks up by session id only when there is no vendor_data', async () => {
    await handleDiditWebhook(webhook(session({ vendor_data: undefined })))
    expect(findFirst).toHaveBeenCalledTimes(1)
  })

  it('acknowledges (200, so Didit stops retrying) when no user matches', async () => {
    findFirst.mockResolvedValue(undefined)
    const res = await handleDiditWebhook(webhook(session()))
    expect(res.status).toBe(200)
    expect((await res.json()).message).toBe('User not found, but acknowledged')
    expect(db.update).not.toHaveBeenCalled()
  })
})

describe('state guards', () => {
  it('ignores events for a session the user has replaced', async () => {
    findFirst.mockResolvedValue({ id: 'user-1', kycStatus: 'pending', kycSessionId: 'sess-NEW' })
    const res = await handleDiditWebhook(webhook(session({ status: 'Expired' })))
    expect((await res.json()).message).toBe('Stale session, acknowledged')
    expect(db.update).not.toHaveBeenCalled()
  })

  it('never downgrades an approved user', async () => {
    findFirst.mockResolvedValue({ id: 'user-1', kycStatus: 'approved', kycSessionId: 'sess-1' })
    const res = await handleDiditWebhook(webhook(session({ status: 'Expired' })))
    expect((await res.json()).message).toBe('User already approved, acknowledged')
    expect(db.update).not.toHaveBeenCalled()
  })

  it('re-approving an approved user is allowed and refreshes the verified time', async () => {
    findFirst.mockResolvedValue({ id: 'user-1', kycStatus: 'approved', kycSessionId: 'sess-1' })
    await handleDiditWebhook(webhook(session()))
    expect(db.update).toHaveBeenCalled()
  })
})

describe('status mapping and persistence', () => {
  it.each([
    ['Approved', 'approved', false],
    ['Declined', 'rejected', true],
    ['rejected', 'rejected', true],
    ['In Review', 'in_review', false],
    ['In-Progress', 'pending', false],
    ['Not Started', 'pending', false],
    ['Abandoned', 'abandoned', true],
    ['Expired', 'expired', true],
    ['Kyc Expired', 'expired', true],
    ['Something New', 'pending', false],
  ])('maps Didit status %j to %s (canResubmit=%s)', async (diditStatus, internal, canResubmit) => {
    const res = await handleDiditWebhook(webhook(session({ status: diditStatus })))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ message: 'Webhook processed successfully', status: internal, canResubmit })
  })

  it('stamps kycVerifiedAt only on approval and always records the session id', async () => {
    await handleDiditWebhook(webhook(session({ status: 'Approved' })))
    expect(set.mock.calls[0][0]).toMatchObject({ kycStatus: 'approved', kycSessionId: 'sess-1' })
    expect(set.mock.calls[0][0].kycVerifiedAt).toBeInstanceOf(Date)

    await handleDiditWebhook(webhook(session({ status: 'In Review', decision: { reason: 'blurry' } })))
    expect(set.mock.calls[1][0]).toMatchObject({ kycStatus: 'in_review' })
    expect(set.mock.calls[1][0]).not.toHaveProperty('kycVerifiedAt')
  })

  it('adopts the incoming session id for users who had none stored', async () => {
    findFirst.mockResolvedValue({ id: 'user-1', kycStatus: 'not_started', kycSessionId: null })
    await handleDiditWebhook(webhook(session({ status: 'In Review' })))
    expect(set.mock.calls[0][0].kycSessionId).toBe('sess-1')
  })
})

describe('failure handling', () => {
  it('answers 500 for a validly signed but unparsable body so Didit retries', async () => {
    const res = await handleDiditWebhook(webhook(null, {}, 'not json'))
    expect(res.status).toBe(500)
  })

  it('answers 500 when the database write fails', async () => {
    where.mockRejectedValue(new Error('db down'))
    const res = await handleDiditWebhook(webhook(session()))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Error processing webhook' })
  })
})

describe('exports', () => {
  it('lists the statuses from which a user may start a new session', () => {
    expect([...RESUBMITTABLE_KYC_STATUSES]).toEqual(['rejected', 'abandoned', 'expired', 'not_started'])
  })

  it('healthcheck reports the endpoint is active', async () => {
    const body = await diditWebhookHealthcheck().json()
    expect(body.message).toBe('Didit webhook endpoint is active')
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false)
  })
})
