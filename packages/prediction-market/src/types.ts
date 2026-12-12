import type { EventCreationMode, EventCreationStatus } from './event-creation.js'

/** Framework-free market / outcome shapes used by order helpers and the UI. */
export interface PredictionMarketOutcome {
  id: string
  label: string
  outcomeIndex: 0 | 1
  tokenId?: string
  buyPrice?: number
}

export interface PredictionMarket {
  id: string
  question: string
  slug: string
  status: EventCreationStatus | 'open' | 'resolved' | 'closed'
  creationMode: EventCreationMode
  outcomes: PredictionMarketOutcome[]
  category?: string
  resolutionSource?: string
  resolutionRules?: string
  startsAt?: string
  createdAt: string
  operatorShareBps: number
  source: 'internal' | 'mirrored'
}

export interface CreateInternalMarketInput {
  question: string
  category?: string
  resolutionSource?: string
  resolutionRules?: string
  outcomeYes?: string
  outcomeNo?: string
  startsAt?: string | Date | null
  walletAddress?: string | null
  operatorShareBps?: number
  creationMode?: EventCreationMode
}
