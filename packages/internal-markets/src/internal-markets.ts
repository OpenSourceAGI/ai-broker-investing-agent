/**
 * Internally created prediction markets for AI Broker.
 * Uses Kuest event-creation helpers + fee/order risk guards without altering them.
 */

import {
  DEFAULT_OPERATOR_TAKER_FEE_SHARE_BPS,
  MAX_OPERATOR_TAKER_FEE_SHARE_BPS,
  MIN_OPERATOR_TAKER_FEE_SHARE_BPS,
  OUTCOME_INDEX,
} from './constants.js'
import {
  buildEventCreationSeriesSlug,
  buildEventCreationTimestampSeed,
  slugifyEventCreationValue,
  type EventCreationMode,
} from './event-creation.js'
import type { CreateInternalMarketInput, PredictionMarket } from './types.js'

export type InternalMarketValidationError =
  | 'MISSING_QUESTION'
  | 'QUESTION_TOO_SHORT'
  | 'INVALID_OPERATOR_SHARE_BPS'
  | 'INVALID_STARTS_AT'

export type CreateInternalMarketResult =
  | { ok: true; market: PredictionMarket }
  | { ok: false; reason: InternalMarketValidationError }

const MIN_QUESTION_LENGTH = 8

function normalizeOperatorShareBps(value: number | undefined): number | null {
  const raw = value ?? DEFAULT_OPERATOR_TAKER_FEE_SHARE_BPS
  if (!Number.isFinite(raw)) {
    return null
  }
  const bps = Math.trunc(raw)
  if (bps < MIN_OPERATOR_TAKER_FEE_SHARE_BPS || bps > MAX_OPERATOR_TAKER_FEE_SHARE_BPS) {
    return null
  }
  return bps
}

function resolveStartsAt(value: string | Date | null | undefined): Date | null {
  if (value == null || value === '') {
    return null
  }
  const parsed = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }
  return parsed
}

/**
 * Validate and materialize an internal (operator-created) binary market draft.
 * Rejects operator fee shares outside the Kuest 20%–45% band — does not clamp up/down.
 */
export function createInternalMarket(input: CreateInternalMarketInput): CreateInternalMarketResult {
  const question = input.question?.trim() ?? ''
  if (!question) {
    return { ok: false, reason: 'MISSING_QUESTION' }
  }
  if (question.length < MIN_QUESTION_LENGTH) {
    return { ok: false, reason: 'QUESTION_TOO_SHORT' }
  }

  const operatorShareBps = normalizeOperatorShareBps(input.operatorShareBps)
  if (operatorShareBps == null) {
    return { ok: false, reason: 'INVALID_OPERATOR_SHARE_BPS' }
  }

  let startsAt: Date | null = null
  if (input.startsAt != null && input.startsAt !== '') {
    startsAt = resolveStartsAt(input.startsAt)
    if (!startsAt) {
      return { ok: false, reason: 'INVALID_STARTS_AT' }
    }
  }

  const createdAt = new Date()
  const seedDate = startsAt ?? createdAt
  const slugBase = slugifyEventCreationValue(question)
  const seriesSlug =
    buildEventCreationSeriesSlug({
      name: question,
      timestampSeed: buildEventCreationTimestampSeed(seedDate),
      walletAddress: input.walletAddress,
    }) || slugBase

  const creationMode: EventCreationMode = input.creationMode ?? 'single'
  const yesLabel = input.outcomeYes?.trim() || 'Yes'
  const noLabel = input.outcomeNo?.trim() || 'No'
  const id = `internal:${seriesSlug || slugBase || `market-${createdAt.getTime()}`}`

  const market: PredictionMarket = {
    id,
    question,
    slug: seriesSlug || slugBase,
    status: 'draft',
    creationMode,
    category: input.category?.trim() || undefined,
    resolutionSource: input.resolutionSource?.trim() || undefined,
    resolutionRules: input.resolutionRules?.trim() || undefined,
    startsAt: startsAt?.toISOString(),
    createdAt: createdAt.toISOString(),
    operatorShareBps,
    source: 'internal',
    outcomes: [
      {
        id: `${id}:yes`,
        label: yesLabel,
        outcomeIndex: OUTCOME_INDEX.YES,
      },
      {
        id: `${id}:no`,
        label: noLabel,
        outcomeIndex: OUTCOME_INDEX.NO,
      },
    ],
  }

  return { ok: true, market }
}

/** In-memory catalog used by the web UI until D1 persistence is wired. */
export class InternalMarketCatalog {
  private readonly markets = new Map<string, PredictionMarket>()
  /** Insertion order (newest first). Timestamps alone can collide within a ms. */
  private readonly order: string[] = []

  list(): PredictionMarket[] {
    return this.order
      .map((id) => this.markets.get(id))
      .filter((market): market is PredictionMarket => market != null)
  }

  get(id: string): PredictionMarket | undefined {
    return this.markets.get(id)
  }

  add(input: CreateInternalMarketInput): CreateInternalMarketResult {
    const result = createInternalMarket(input)
    if (!result.ok) {
      return result
    }
    this.markets.set(result.market.id, result.market)
    this.order.unshift(result.market.id)
    return result
  }

  clear(): void {
    this.markets.clear()
    this.order.length = 0
  }
}

export const defaultInternalMarketCatalog = new InternalMarketCatalog()
