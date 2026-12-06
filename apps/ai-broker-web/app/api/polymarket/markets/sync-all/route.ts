import { NextRequest, NextResponse } from 'next/server'
import {
  DEFAULT_SYNC_WALL_TIME_MS,
  MARKET_PAGE_SIZE,
  syncAllMarkets,
} from '@/packages/investing/src/prediction'

/** Safer default than unlimited — UI already requests 1000. */
const DEFAULT_MAX_MARKETS = 1000

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const maxMarkets =
      body.maxMarkets !== undefined ? Number(body.maxMarkets) : DEFAULT_MAX_MARKETS
    // Full price history across every market is what blew Worker memory when
    // combined with materializing the whole catalog. Default off for HTTP;
    // callers (and the /predict UI) can still opt in — processing is paged.
    const syncPriceHistory = body.syncPriceHistory === true
    const pageSize =
      body.pageSize !== undefined ? Number(body.pageSize) : MARKET_PAGE_SIZE
    const maxWallTimeMs =
      body.maxWallTimeMs !== undefined
        ? Number(body.maxWallTimeMs)
        : DEFAULT_SYNC_WALL_TIME_MS

    const maxMarketsMsg = maxMarkets === 0 ? 'ALL' : maxMarkets
    console.log(
      `Starting sync of markets (max: ${maxMarketsMsg}, price history: ${syncPriceHistory}, pageSize: ${pageSize})...`,
    )
    const startTime = Date.now()

    const result = await syncAllMarkets(maxMarkets, syncPriceHistory, {
      pageSize,
      maxWallTimeMs,
    })

    const duration = ((Date.now() - startTime) / 1000).toFixed(2)
    const message = syncPriceHistory
      ? `Synced ${result.markets} markets with ${result.pricePoints} price data points in ${duration}s`
      : `Synced ${result.markets} markets in ${duration}s`
    const finalMessage = result.stoppedEarly
      ? `${message} (stopped early${result.reason ? `: ${result.reason}` : ''})`
      : message

    console.log(finalMessage)

    return NextResponse.json({
      success: true,
      markets: result.markets,
      pricePoints: result.pricePoints || 0,
      pages: result.pages ?? 0,
      stoppedEarly: Boolean(result.stoppedEarly),
      reason: result.reason,
      duration: `${duration}s`,
      message: finalMessage,
      timestamp: new Date().toISOString(),
    })
  } catch (error: any) {
    console.error('Polymarket sync all error:', error)

    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to sync all markets',
        timestamp: new Date().toISOString(),
      },
      { status: 500 },
    )
  }
}
