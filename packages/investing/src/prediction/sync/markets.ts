import { firstClobTokenId } from "../utils/token-ids";
import {
  fetchMarkets,
  forEachMarketPage,
  MARKET_PAGE_SIZE,
} from "../api/markets";
import { saveMarkets } from "../db/markets";
import { syncPriceHistory } from "./prices";

/** Max concurrent CLOB price-history fetches — keeps peak memory low on Workers. */
export const DEFAULT_PRICE_HISTORY_CONCURRENCY = 2;

/**
 * Soft wall-time budget for HTTP-triggered sync-all on Cloudflare Workers.
 * Returning partial results beats an exceededMemory / hard kill mid-flight.
 */
export const DEFAULT_SYNC_WALL_TIME_MS = 25_000;

export type SyncMarketsOptions = {
  pageSize?: number;
  priceHistoryConcurrency?: number;
  /** Abort after this many ms and return what was synced (0 = no budget). */
  maxWallTimeMs?: number;
};

export type SyncMarketsResult = {
  markets: number;
  pricePoints: number;
  pages?: number;
  stoppedEarly?: boolean;
  reason?: string;
};

/**
 * Runs `worker` over `items` with at most `concurrency` in flight.
 * Results resolve in input order; failures are swallowed by the worker.
 */
export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function run(): Promise<void> {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await worker(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => run()));
  return results;
}

/**
 * Syncs price history for markets that have a valid first CLOB token ID.
 * Processes with bounded concurrency so response bodies do not pile up.
 */
export async function syncPriceHistoryForMarkets(
  markets: any[],
  options: {
    concurrency?: number;
    interval?: string;
  } = {},
): Promise<{ pricePoints: number; synced: number }> {
  const concurrency = options.concurrency ?? DEFAULT_PRICE_HISTORY_CONCURRENCY;
  const interval = options.interval ?? "1h";
  let totalPricePoints = 0;
  let synced = 0;

  await mapWithConcurrency(markets, concurrency, async (market) => {
    const tokenId = firstClobTokenId(market.clobTokenIds);
    if (!tokenId) return;

    try {
      const result = await syncPriceHistory(tokenId, { interval });
      totalPricePoints += result.pricePoints;
      synced += 1;
    } catch (error: any) {
      // Only log details for unexpected errors (not 400s which are common for invalid tokens)
      if (
        error.message?.includes("400") ||
        error.message?.includes("Invalid token")
      ) {
        console.log(`Skipping market ${market.id} - ${error.message}`);
      } else {
        console.error(
          `Error syncing price history for market ${market.id}:`,
          error.message,
        );
      }
    }
  });

  return { pricePoints: totalPricePoints, synced };
}

/**
 * Syncs markets from Polymarket API to the database.
 * Upserts fresh data sorted by 24h volume (existing rows are kept).
 * Also fetches and stores price history for markets with token IDs.
 * @param limit - Maximum number of markets to sync (default: 200)
 * @param syncPriceHistoryFlag - Whether to also fetch price history (default: true)
 * @returns Object with count of synced markets and price history data points
 */
export async function syncMarkets(limit = 200, syncPriceHistoryFlag = true) {
  try {
    console.log("Starting Polymarket markets sync...");

    // Upsert only. This used to delete the whole table first, so a failed or
    // rate-limited fetch left the site with no markets at all — and anyone
    // could trigger it through `GET /api/polymarket/markets?sync=true`.
    // Ended markets are retired by `deactivateExpiredMarkets` instead.
    const markets: any = await fetchMarkets(limit, "volume24hr");
    await saveMarkets(markets);
    console.log(`Saved ${markets.length} markets`);

    let totalPricePoints = 0;

    if (syncPriceHistoryFlag) {
      console.log("Fetching price history for markets...");
      const priceResult = await syncPriceHistoryForMarkets(markets);
      totalPricePoints = priceResult.pricePoints;
      console.log(
        `Saved ${totalPricePoints} price data points across all markets`,
      );
    }

    return { markets: markets.length, pricePoints: totalPricePoints };
  } catch (error: any) {
    console.error("Fatal error in syncMarkets:", error.message);
    throw error;
  }
}

/**
 * Syncs active markets from Polymarket to D1 page-by-page.
 *
 * Never materializes the full Gamma catalog in memory — each page is saved
 * (and optionally price-synced) before the next page is fetched. That is the
 * fix for Worker `exceededMemory` on POST `/api/polymarket/markets/sync-all`.
 *
 * @param maxMarkets - Cap on markets (default: 0 for unlimited)
 * @param syncPriceHistoryFlag - Whether to also fetch price history (default: true)
 * @param options - Page size, price-history concurrency, optional wall-time budget
 */
export async function syncAllMarkets(
  maxMarkets = 0,
  syncPriceHistoryFlag = true,
  options: SyncMarketsOptions = {},
): Promise<SyncMarketsResult> {
  try {
    console.log("Starting Polymarket all markets sync...");

    const pageSize = options.pageSize ?? MARKET_PAGE_SIZE;
    const priceHistoryConcurrency =
      options.priceHistoryConcurrency ?? DEFAULT_PRICE_HISTORY_CONCURRENCY;
    // No wall-time budget by default — cron/refill callers need the full run.
    // HTTP sync-all passes DEFAULT_SYNC_WALL_TIME_MS to avoid Worker kills.
    const maxWallTimeMs = options.maxWallTimeMs ?? 0;
    const startedAt = Date.now();

    let totalMarkets = 0;
    let totalPricePoints = 0;
    let stopReason: string | undefined;

    const pageResult = await forEachMarketPage({
      sortBy: "volume24hr",
      maxMarkets,
      pageSize,
      onPage: async (page, meta) => {
        await saveMarkets(page);
        totalMarkets = meta.fetchedSoFar;
        console.log(
          `Saved page ${meta.pageIndex + 1} (${page.length} markets, ${totalMarkets} total)`,
        );

        if (syncPriceHistoryFlag && page.length > 0) {
          const priceResult = await syncPriceHistoryForMarkets(page, {
            concurrency: priceHistoryConcurrency,
          });
          totalPricePoints += priceResult.pricePoints;
        }

        if (maxWallTimeMs > 0 && Date.now() - startedAt >= maxWallTimeMs) {
          stopReason = "wall_time_budget";
          console.log(
            `Stopping sync early after ${Date.now() - startedAt}ms (wall-time budget ${maxWallTimeMs}ms)`,
          );
          return { stop: true };
        }
      },
    });

    console.log(
      `Synced ${totalMarkets} markets` +
        (syncPriceHistoryFlag
          ? ` with ${totalPricePoints} price data points`
          : "") +
        (pageResult.stoppedEarly || stopReason ? " (stopped early)" : ""),
    );

    return {
      markets: totalMarkets,
      pricePoints: totalPricePoints,
      pages: pageResult.pages,
      stoppedEarly: pageResult.stoppedEarly || Boolean(stopReason),
      reason: stopReason,
    };
  } catch (error: any) {
    console.error("Fatal error in syncAllMarkets:", error.message);
    throw error;
  }
}
