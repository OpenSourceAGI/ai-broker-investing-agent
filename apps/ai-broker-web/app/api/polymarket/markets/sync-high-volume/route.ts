import { NextRequest, NextResponse } from 'next/server'
import {
  DEFAULT_SYNC_WALL_TIME_MS,
  forEachMarketPage,
  MARKET_PAGE_SIZE,
  saveMarkets,
  syncPriceHistoryForMarkets,
} from '@/packages/investing/src/prediction'

export const dynamic = 'force-dynamic'

/**
 * POST /api/polymarket/markets/sync-high-volume
 * Body: { minVolume?: number, interval?: string, maxMarkets?: number }
 *
 * Streams active markets page-by-page, keeps only those above the volume
 * threshold, and stores their historical price data. Avoids loading the full
 * Gamma catalog into Worker memory.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const minVolume = body.minVolume || 100000 // Default to 100k
    const interval = body.interval || '1h' // Default to 1-hour intervals
    const maxMarkets =
      body.maxMarkets !== undefined ? Number(body.maxMarkets) : 0
    const maxWallTimeMs =
      body.maxWallTimeMs !== undefined
        ? Number(body.maxWallTimeMs)
        : DEFAULT_SYNC_WALL_TIME_MS

    console.log(
      `Starting high-volume markets sync (min volume: $${minVolume.toLocaleString()})...`,
    )
    const startTime = Date.now()

    let matchedMarkets = 0
    let totalPricePoints = 0
    let successCount = 0
    let failCount = 0
    let stopReason: string | undefined

    const pageResult = await forEachMarketPage({
      sortBy: 'volume24hr',
      maxMarkets,
      pageSize: MARKET_PAGE_SIZE,
      onPage: async (page) => {
        const highVolumeMarkets = page.filter((market: any) => {
          try {
            const volume =
              market.volume24hr || market.volumeNum || market.volumeTotal || 0
            return volume >= minVolume
          } catch (error: any) {
            console.error(`Error filtering market ${market?.id}:`, error.message)
            return false
          }
        })

        if (highVolumeMarkets.length === 0) {
          // Markets are sorted by volume desc — once a full page is below the
          // threshold, later pages will be too.
          if (page.length > 0) {
            const last = page[page.length - 1]
            const lastVolume =
              last.volume24hr || last.volumeNum || last.volumeTotal || 0
            if (lastVolume < minVolume) {
              stopReason = 'below_volume_threshold'
              return { stop: true }
            }
          }
          return
        }

        await saveMarkets(highVolumeMarkets)
        matchedMarkets += highVolumeMarkets.length
        console.log(
          `Saved ${highVolumeMarkets.length} high-volume markets (total matched: ${matchedMarkets})`,
        )

        try {
          const priceResult = await syncPriceHistoryForMarkets(highVolumeMarkets, {
            interval,
            concurrency: 2,
          })
          totalPricePoints += priceResult.pricePoints
          successCount += priceResult.synced
          failCount += highVolumeMarkets.length - priceResult.synced
        } catch (error: any) {
          failCount += highVolumeMarkets.length
          console.error('Failed price-history batch:', error.message)
        }

        if (maxWallTimeMs > 0 && Date.now() - startTime >= maxWallTimeMs) {
          stopReason = 'wall_time_budget'
          return { stop: true }
        }
      },
    })

    const duration = ((Date.now() - startTime) / 1000).toFixed(2)
    const message =
      `Synced ${matchedMarkets} markets with volume >= $${minVolume.toLocaleString()}. ` +
      `Saved ${totalPricePoints} price data points (${successCount} successful, ${failCount} failed) in ${duration}s` +
      (pageResult.stoppedEarly || stopReason
        ? ` (stopped early${stopReason ? `: ${stopReason}` : ''})`
        : '')

    console.log(message)

    return NextResponse.json({
      success: true,
      markets: matchedMarkets,
      pricePoints: totalPricePoints,
      priceHistorySuccess: successCount,
      priceHistoryFailed: failCount,
      stoppedEarly: pageResult.stoppedEarly || Boolean(stopReason),
      reason: stopReason,
      duration: `${duration}s`,
      minVolume,
      interval,
      message,
      timestamp: new Date().toISOString(),
    })
  } catch (error: any) {
    console.error('High-volume markets sync error:', error)

    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to sync high-volume markets',
        timestamp: new Date().toISOString(),
      },
      { status: 500 },
    )
  }
}

/**
 * GET /api/polymarket/markets/sync-high-volume
 * Returns information about the endpoint
 */
export async function GET() {
  return NextResponse.json({
    endpoint: '/api/polymarket/markets/sync-high-volume',
    method: 'POST',
    description:
      'Syncs active markets with volume above a threshold and stores their historical price data (paged, Worker-safe)',
    parameters: {
      minVolume: {
        type: 'number',
        default: 100000,
        description: 'Minimum 24h volume in USD to filter markets',
      },
      interval: {
        type: 'string',
        default: '1h',
        description: 'Time interval for price history data (e.g., "1h", "1d", "max")',
      },
      maxMarkets: {
        type: 'number',
        default: 0,
        description: 'Optional cap on markets scanned from Gamma (0 = until volume drops below threshold)',
      },
    },
    example: {
      request: {
        minVolume: 100000,
        interval: '1h',
      },
    },
  })
}
