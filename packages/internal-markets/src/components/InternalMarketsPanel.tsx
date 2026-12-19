'use client'

import { useMemo, useState, type FormEvent } from 'react'
import {
  DEFAULT_OPERATOR_TAKER_FEE_SHARE_BPS,
  MAX_OPERATOR_TAKER_FEE_SHARE_BPS,
  MIN_OPERATOR_TAKER_FEE_SHARE_BPS,
} from '../constants.js'
import {
  createInternalMarket,
  type CreateInternalMarketResult,
} from '../internal-markets.js'
import type { CreateInternalMarketInput, PredictionMarket } from '../types.js'

export interface InternalMarketsPanelProps {
  /** Seed markets shown on first render (e.g. from an API). */
  initialMarkets?: PredictionMarket[]
  /** Optional wallet used for series slug suffix (Kuest creator tail). */
  walletAddress?: string | null
  /** Called after a draft is validated and added locally. */
  onCreate?: (market: PredictionMarket) => void
  className?: string
}

const ERROR_COPY: Record<string, string> = {
  MISSING_QUESTION: 'Enter a market question.',
  QUESTION_TOO_SHORT: 'Question must be at least 8 characters.',
  INVALID_OPERATOR_SHARE_BPS: `Operator fee share must be between ${MIN_OPERATOR_TAKER_FEE_SHARE_BPS / 100}% and ${MAX_OPERATOR_TAKER_FEE_SHARE_BPS / 100}%.`,
  INVALID_STARTS_AT: 'Start time is not a valid date.',
}

/**
 * UI for listing and drafting internally created prediction markets.
 * Trading risk rules stay in the package helpers — this form only collects input.
 */
export function InternalMarketsPanel({
  initialMarkets = [],
  walletAddress = null,
  onCreate,
  className,
}: InternalMarketsPanelProps) {
  const [markets, setMarkets] = useState<PredictionMarket[]>(initialMarkets)
  const [question, setQuestion] = useState('')
  const [category, setCategory] = useState('macro')
  const [resolutionSource, setResolutionSource] = useState('')
  const [resolutionRules, setResolutionRules] = useState('')
  const [operatorShareBps, setOperatorShareBps] = useState(String(DEFAULT_OPERATOR_TAKER_FEE_SHARE_BPS))
  const [error, setError] = useState<string | null>(null)
  const [lastCreatedId, setLastCreatedId] = useState<string | null>(null)

  const sorted = useMemo(
    () => [...markets].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [markets],
  )

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const input: CreateInternalMarketInput = {
      question,
      category,
      resolutionSource,
      resolutionRules,
      walletAddress,
      operatorShareBps: Number.parseInt(operatorShareBps, 10),
      creationMode: 'single',
    }

    const result: CreateInternalMarketResult = createInternalMarket(input)
    if (!result.ok) {
      setError(ERROR_COPY[result.reason] ?? result.reason)
      return
    }

    setMarkets((prev) => [result.market, ...prev])
    setLastCreatedId(result.market.id)
    setQuestion('')
    setResolutionSource('')
    setResolutionRules('')
    onCreate?.(result.market)
  }

  return (
    <div className={className ?? 'space-y-8'}>
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Create internal market</h2>
          <p className="text-sm text-muted-foreground">
            Draft an operator-created binary market using Kuest creation helpers. Fee share stays
            inside the documented {MIN_OPERATOR_TAKER_FEE_SHARE_BPS / 100}–
            {MAX_OPERATOR_TAKER_FEE_SHARE_BPS / 100}% band.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-4 max-w-xl">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Question</span>
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Will the Fed cut rates before July?"
              className="h-10 rounded-md border border-input bg-background px-3"
              required
            />
          </label>

          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Category</span>
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 rounded-md border border-input bg-background px-3"
            />
          </label>

          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">
              Operator fee share (bps, {MIN_OPERATOR_TAKER_FEE_SHARE_BPS}–
              {MAX_OPERATOR_TAKER_FEE_SHARE_BPS})
            </span>
            <input
              type="number"
              min={MIN_OPERATOR_TAKER_FEE_SHARE_BPS}
              max={MAX_OPERATOR_TAKER_FEE_SHARE_BPS}
              step={100}
              value={operatorShareBps}
              onChange={(e) => setOperatorShareBps(e.target.value)}
              className="h-10 rounded-md border border-input bg-background px-3"
            />
          </label>

          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Resolution source</span>
            <input
              value={resolutionSource}
              onChange={(e) => setResolutionSource(e.target.value)}
              placeholder="https://…"
              className="h-10 rounded-md border border-input bg-background px-3"
            />
          </label>

          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Resolution rules</span>
            <textarea
              value={resolutionRules}
              onChange={(e) => setResolutionRules(e.target.value)}
              rows={3}
              className="rounded-md border border-input bg-background px-3 py-2"
            />
          </label>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          <button
            type="submit"
            className="inline-flex h-10 w-fit items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Draft market
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Internal markets</h2>
          <p className="text-sm text-muted-foreground">
            Markets created here are AI Broker–owned drafts. On-chain deploy still uses authentic
            Kuest contracts and orderbook modules.
          </p>
        </div>

        {sorted.length === 0 ? (
          <p className="text-sm text-muted-foreground">No internal markets yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {sorted.map((market) => (
              <li
                key={market.id}
                className={`px-4 py-3 ${lastCreatedId === market.id ? 'bg-muted/40' : ''}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium">{market.question}</p>
                  <span className="text-xs uppercase tracking-wide text-muted-foreground">
                    {market.status} · {market.operatorShareBps / 100}% fee share
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {market.slug}
                  {market.category ? ` · ${market.category}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
