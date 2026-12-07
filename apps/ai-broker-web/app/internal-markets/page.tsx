"use client"

import Link from "next/link"
import { Sparkles } from "lucide-react"
import { InternalMarketsPanel } from "prediction-market/components"

/**
 * Internally created prediction markets (Kuest-derived helpers).
 * Distinct from `/predict`, which browses mirrored Polymarket/Kalshi venues.
 */
export default function InternalMarketsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl p-4 md:p-8 space-y-6">
      <div className="flex items-start gap-3">
        <div className="p-2 bg-amber-500/10 rounded-full">
          <Sparkles className="h-5 w-5 text-amber-600" />
        </div>
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">Internal Markets</h1>
          <p className="text-sm text-muted-foreground">
            Create and review AI Broker–owned prediction markets. Venue browsing for Polymarket and
            Kalshi stays on{" "}
            <Link href="/predict" className="underline underline-offset-2">
              Prediction Markets
            </Link>
            . On-chain deploy uses authentic Kuest contracts — trading and fee guards are not
            loosened here.
          </p>
        </div>
      </div>

      <InternalMarketsPanel />
    </div>
  )
}
