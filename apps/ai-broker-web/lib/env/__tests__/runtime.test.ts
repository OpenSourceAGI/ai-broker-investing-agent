/**
 * @fileoverview Tests for serverEnv: the Worker env wins over the stashed
 * global env, which wins over process.env, and blank values never count.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const workerEnv = vi.hoisted(() => ({ current: undefined as unknown }))

vi.mock('cloudflare:workers', () => ({
  get env() {
    if (workerEnv.current instanceof Error) throw workerEnv.current
    return workerEnv.current
  },
}))

import { serverEnv } from '../runtime'

const NAME = 'SERVER_ENV_TEST_VAR'

beforeEach(() => {
  workerEnv.current = undefined
  delete (globalThis as Record<string, unknown>).__CLOUDFLARE_ENV__
  vi.stubEnv(NAME, '')
})

afterEach(() => {
  delete (globalThis as Record<string, unknown>).__CLOUDFLARE_ENV__
})

describe('serverEnv', () => {
  it('returns undefined when nothing defines the variable', () => {
    vi.unstubAllEnvs()
    expect(serverEnv(NAME)).toBeUndefined()
  })

  it('falls back to process.env', () => {
    vi.stubEnv(NAME, 'from-process')
    expect(serverEnv(NAME)).toBe('from-process')
  })

  it('prefers the stashed global env over process.env', () => {
    vi.stubEnv(NAME, 'from-process')
    ;(globalThis as Record<string, unknown>).__CLOUDFLARE_ENV__ = { [NAME]: 'from-global' }
    expect(serverEnv(NAME)).toBe('from-global')
  })

  it('prefers the Worker env over everything else', () => {
    vi.stubEnv(NAME, 'from-process')
    ;(globalThis as Record<string, unknown>).__CLOUDFLARE_ENV__ = { [NAME]: 'from-global' }
    workerEnv.current = { [NAME]: 'from-worker' }
    expect(serverEnv(NAME)).toBe('from-worker')
  })

  it('treats empty strings as unset and falls through to the next source', () => {
    workerEnv.current = { [NAME]: '' }
    ;(globalThis as Record<string, unknown>).__CLOUDFLARE_ENV__ = { [NAME]: '' }
    vi.stubEnv(NAME, 'from-process')
    expect(serverEnv(NAME)).toBe('from-process')
  })

  it('ignores non-string values in the Worker env (bindings)', () => {
    workerEnv.current = { [NAME]: { binding: true } }
    vi.stubEnv(NAME, 'from-process')
    expect(serverEnv(NAME)).toBe('from-process')
  })

  it('survives the Worker env throwing on access', () => {
    workerEnv.current = new Error('not in workerd')
    vi.stubEnv(NAME, 'from-process')
    expect(serverEnv(NAME)).toBe('from-process')
  })

  it('survives a missing Worker env object', () => {
    workerEnv.current = null
    vi.stubEnv(NAME, 'from-process')
    expect(serverEnv(NAME)).toBe('from-process')
  })

  it('survives a stashed global env that throws on read', () => {
    Object.defineProperty(globalThis, '__CLOUDFLARE_ENV__', {
      configurable: true,
      get() {
        throw new Error('boom')
      },
    })
    vi.stubEnv(NAME, 'from-process')
    expect(serverEnv(NAME)).toBe('from-process')
  })
})
