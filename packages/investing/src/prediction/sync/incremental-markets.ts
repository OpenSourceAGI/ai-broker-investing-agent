import {
  forEachMarketPage,
  MARKET_PAGE_SIZE,
} from "../api/markets";
import { fetchMarketDetails, fetchMarketsDashboard } from "../api/analytics";
import { saveMarkets } from "../db/markets";
import { saveHolders } from "../db/positions";
import {
  DEFAULT_PRICE_HISTORY_CONCURRENCY,
  mapWithConcurrency,
  syncPriceHistoryForMarkets,
} from "./markets";

/**
 * Incrementally syncs markets from Polymarket API to the database.
 * Updates existing markets and adds new ones without deleting the entire table.
 * This is ideal for cron jobs that run frequently.
 *
 * Processes Gamma pages one at a time so peak memory stays Worker-safe.
 *
 * @param maxMarkets - Maximum number of markets to sync (default: 1000)
 * @param syncPriceHistoryFlag - Whether to also fetch price history (default: true)
 * @param syncHoldersFlag - Whether to also fetch top holders (default: true)
 * @returns Object with count of synced markets, price points, and holders
 */
export async function syncMarketsIncremental(
  maxMarkets = 1000,
  syncPriceHistoryFlag = true,
  syncHoldersFlag = true,
  options: {
    pageSize?: number;
    priceHistoryConcurrency?: number;
    holderConcurrency?: number;
    maxWallTimeMs?: number;
  } = {},
) {
  try {
    console.log(`Starting incremental Polymarket markets sync (max: ${maxMarkets})...`);

    const pageSize = options.pageSize ?? MARKET_PAGE_SIZE;
    const priceHistoryConcurrency =
      options.priceHistoryConcurrency ?? DEFAULT_PRICE_HISTORY_CONCURRENCY;
    // Holders API is heavier — keep concurrency lower than price history.
    const holderConcurrency = options.holderConcurrency ?? 2;
    // No wall-time budget by default (cron/refill). HTTP callers may pass one.
    const maxWallTimeMs = options.maxWallTimeMs ?? 0;
    const startedAt = Date.now();

    let totalMarkets = 0;
    let totalPricePoints = 0;
    let successfulPriceUpdates = 0;
    let totalHolders = 0;
    let successfulHolderUpdates = 0;
    let stopReason: string | undefined;

    const pageResult = await forEachMarketPage({
      sortBy: "volume24hr",
      maxMarkets,
      pageSize,
      onPage: async (page, meta) => {
        await saveMarkets(page);
        totalMarkets = meta.fetchedSoFar;
        console.log(
          `Synced page ${meta.pageIndex + 1} (${page.length} markets, ${totalMarkets} total upsert)`,
        );

        if (syncPriceHistoryFlag && page.length > 0) {
          const priceResult = await syncPriceHistoryForMarkets(page, {
            concurrency: priceHistoryConcurrency,
          });
          totalPricePoints += priceResult.pricePoints;
          successfulPriceUpdates += priceResult.synced;
        }

        if (syncHoldersFlag && page.length > 0) {
          const holderStats = await syncHoldersForMarkets(page, {
            concurrency: holderConcurrency,
          });
          totalHolders += holderStats.holders;
          successfulHolderUpdates += holderStats.updates;
        }

        if (maxWallTimeMs > 0 && Date.now() - startedAt >= maxWallTimeMs) {
          stopReason = "wall_time_budget";
          console.log(
            `Stopping incremental sync early after ${Date.now() - startedAt}ms`,
          );
          return { stop: true };
        }
      },
    });

    if (syncPriceHistoryFlag) {
      console.log(
        `Saved ${totalPricePoints} price data points across ${successfulPriceUpdates} markets`,
      );
    }
    if (syncHoldersFlag) {
      console.log(
        `Saved ${totalHolders} holders across ${successfulHolderUpdates} markets`,
      );
    }

    return {
      markets: totalMarkets,
      pricePoints: totalPricePoints,
      priceHistoryUpdates: successfulPriceUpdates,
      holders: totalHolders,
      holderUpdates: successfulHolderUpdates,
      pages: pageResult.pages,
      stoppedEarly: pageResult.stoppedEarly || Boolean(stopReason),
      reason: stopReason,
    };
  } catch (error: any) {
    console.error("Fatal error in syncMarketsIncremental:", error.message);
    throw error;
  }
}

async function syncHoldersForMarkets(
  markets: any[],
  options: { concurrency?: number } = {},
): Promise<{ holders: number; updates: number }> {
  const concurrency = options.concurrency ?? 2;
  let holders = 0;
  let updates = 0;

  await mapWithConcurrency(markets, concurrency, async (market) => {
    try {
      let eventId =
        market.events && market.events.length > 0
          ? market.events[0].id
          : null;

      if (!eventId) {
        const details = await fetchMarketDetails(market.id);
        if (details && details.events && details.events.length > 0) {
          eventId = details.events[0].id;
        }
      }

      if (!eventId) return;

      const dashboard = await fetchMarketsDashboard(eventId);

      if (dashboard && dashboard.holders && Array.isArray(dashboard.holders)) {
        await saveHolders(market.id, dashboard.holders);
        holders += dashboard.holders.length;
        updates += 1;
      }
    } catch (error: any) {
      if (
        !error.message?.includes("400") &&
        !error.message?.includes("404") &&
        !error.message?.includes("429")
      ) {
        console.error(
          `Error syncing holders for market ${market.id}:`,
          error.message,
        );
      }
    }
  });

  return { holders, updates };
}
