/** Default Gamma page size — keep small so Worker peak memory stays bounded. */
export const MARKET_PAGE_SIZE = 100;

export type MarketPageMeta = {
  offset: number;
  pageIndex: number;
  pageSize: number;
  fetchedSoFar: number;
};

export type MarketPageHandlerResult = void | { stop?: boolean };

export type MarketPageHandler = (
  markets: any[],
  meta: MarketPageMeta,
) => Promise<MarketPageHandlerResult>;

export type ForEachMarketPageOptions = {
  sortBy?: string;
  /** Cap on total markets processed. `0` means no cap. */
  maxMarkets?: number;
  /** Markets requested per Gamma page (default: MARKET_PAGE_SIZE). */
  pageSize?: number;
  onPage: MarketPageHandler;
};

export type ForEachMarketPageResult = {
  pages: number;
  markets: number;
  stoppedEarly: boolean;
};

/**
 * Fetches active prediction markets from the Polymarket Gamma API.
 * @param limit - Maximum number of markets to retrieve (default: 50)
 * @param sortBy - Field to sort results by (default: "volume24hr")
 * @param offset - Number of markets to skip for pagination (default: 0)
 * @returns Array of market objects from Polymarket
 * @throws Error if the API request fails
 */
export async function fetchMarkets(
  limit = 50,
  sortBy = "volume24hr",
  offset = 0,
) {
  try {
    const BASE = "https://gamma-api.polymarket.com";
    const url = new URL(`${BASE}/markets`);

    url.searchParams.set("closed", "false");
    url.searchParams.set("active", "true");
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("offset", String(offset));
    url.searchParams.set("order", sortBy);
    url.searchParams.set("ascending", "false");

    const resp = await fetch(url, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });

    if (!resp.ok) {
      throw new Error(
        `Polymarket API returned ${resp.status} ${resp.statusText}`,
      );
    }

    const data = await resp.json();
    return data;
  } catch (error: any) {
    console.error(
      `Error fetching markets (limit: ${limit}, offset: ${offset}):`,
      error.message,
    );
    throw error;
  }
}

/**
 * Streams active Polymarket markets page-by-page without accumulating the full
 * catalog in memory. Prefer this on Cloudflare Workers — holding every Gamma
 * market payload at once is what OOM'd `/api/polymarket/markets/sync-all`.
 *
 * The handler may return `{ stop: true }` to halt early (e.g. wall-time budget).
 */
export async function forEachMarketPage(
  options: ForEachMarketPageOptions,
): Promise<ForEachMarketPageResult> {
  const {
    sortBy = "volume24hr",
    maxMarkets = 0,
    pageSize = MARKET_PAGE_SIZE,
    onPage,
  } = options;

  let offset = 0;
  let pageIndex = 0;
  let fetchedSoFar = 0;
  let consecutiveErrors = 0;
  const maxConsecutiveErrors = 3;
  let stoppedEarly = false;
  let hasMore = true;

  while (hasMore) {
    const remaining =
      maxMarkets > 0 ? Math.max(0, maxMarkets - fetchedSoFar) : pageSize;
    if (maxMarkets > 0 && remaining === 0) {
      break;
    }

    const limit = maxMarkets > 0 ? Math.min(pageSize, remaining) : pageSize;

    let markets: any[];
    try {
      markets = await fetchMarkets(limit, sortBy, offset);
      consecutiveErrors = 0;
    } catch (error: any) {
      consecutiveErrors++;
      console.error(
        `Error fetching markets batch at offset ${offset} (attempt ${consecutiveErrors}/${maxConsecutiveErrors}):`,
        error.message,
      );

      if (consecutiveErrors >= maxConsecutiveErrors) {
        console.error("Too many consecutive errors, stopping pagination");
        stoppedEarly = true;
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, 1000));
      continue;
    }

    if (!markets || markets.length === 0) {
      break;
    }

    const page = maxMarkets > 0 && fetchedSoFar + markets.length > maxMarkets
      ? markets.slice(0, maxMarkets - fetchedSoFar)
      : markets;

    const handlerResult = await onPage(page, {
      offset,
      pageIndex,
      pageSize: limit,
      fetchedSoFar: fetchedSoFar + page.length,
    });

    fetchedSoFar += page.length;
    offset += markets.length;
    pageIndex += 1;

    if (handlerResult?.stop) {
      stoppedEarly = true;
      break;
    }

    if (
      (maxMarkets > 0 && fetchedSoFar >= maxMarkets) ||
      markets.length < limit
    ) {
      hasMore = false;
    }
  }

  return { pages: pageIndex, markets: fetchedSoFar, stoppedEarly };
}

/**
 * Fetches all active prediction markets from the Polymarket Gamma API using pagination.
 * Prefer {@link forEachMarketPage} on Workers — this still materializes the full array.
 * @param sortBy - Field to sort results by (default: "volume24hr")
 * @param maxMarkets - Maximum total number of markets to retrieve (default: 1000, set to 0 for unlimited)
 * @returns Array of all market objects from Polymarket
 * @throws Error if the API request fails
 */
export async function fetchAllMarkets(
  sortBy = "volume24hr",
  maxMarkets = 1000,
) {
  try {
    const allMarkets: any[] = [];
    await forEachMarketPage({
      sortBy,
      maxMarkets,
      pageSize: MARKET_PAGE_SIZE,
      onPage: async (page) => {
        allMarkets.push(...page);
      },
    });
    return allMarkets;
  } catch (error: any) {
    console.error("Fatal error in fetchAllMarkets:", error.message);
    throw error;
  }
}

/**
 * Searches for active markets matching a query string.
 * @param query - The search query string
 * @param limit - Maximum number of results to return (default: 100)
 * @returns Array of market objects matching the search query
 * @throws Error if the API request fails
 */
export async function searchMarkets(query: string, limit = 100) {
  if (!query || query.trim() === "") {
    return [];
  }

  const searchResults = await searchPublic({
    q: query,
    keep_closed_markets: 0,
    limit_per_type: limit,
    search_tags: true,
    search_profiles: false,
  });

  // Extract markets from search results
  const markets = searchResults.markets || [];

  // Filter to only active markets
  return markets.filter((market: any) => market.active && !market.closed);
}

/**
 * Performs a public search across Polymarket events, markets, and profiles.
 * @param options - Search configuration options
 * @param options.q - The search query string (required)
 * @param options.cache - Whether to use cached results
 * @param options.events_status - Filter by event status
 * @param options.limit_per_type - Maximum results per type
 * @param options.page - Page number for pagination
 * @param options.events_tag - Array of tags to filter events
 * @param options.keep_closed_markets - Include closed markets (0 or 1)
 * @param options.sort - Sort field
 * @param options.ascending - Sort direction
 * @param options.search_tags - Include tags in search
 * @param options.search_profiles - Include profiles in search
 * @param options.recurrence - Recurrence filter
 * @param options.exclude_tag_id - Array of tag IDs to exclude
 * @param options.optimized - Use optimized search
 * @returns Search results object
 * @throws Error if the API request fails
 */
export async function searchPublic(options: {
  q: string;
  cache?: boolean;
  events_status?: string;
  limit_per_type?: number;
  page?: number;
  events_tag?: string[];
  keep_closed_markets?: number;
  sort?: string;
  ascending?: boolean;
  search_tags?: boolean;
  search_profiles?: boolean;
  recurrence?: string;
  exclude_tag_id?: number[];
  optimized?: boolean;
}) {
  const BASE = "https://gamma-api.polymarket.com";
  const url = new URL(`${BASE}/public-search`);

  // Add required query parameter
  url.searchParams.set("q", options.q);

  // Add optional query parameters
  if (options.cache !== undefined)
    url.searchParams.set("cache", String(options.cache));
  if (options.events_status)
    url.searchParams.set("events_status", options.events_status);
  if (options.limit_per_type !== undefined)
    url.searchParams.set("limit_per_type", String(options.limit_per_type));
  if (options.page !== undefined)
    url.searchParams.set("page", String(options.page));
  if (options.events_tag) {
    options.events_tag.forEach((tag) =>
      url.searchParams.append("events_tag", tag),
    );
  }
  if (options.keep_closed_markets !== undefined)
    url.searchParams.set(
      "keep_closed_markets",
      String(options.keep_closed_markets),
    );
  if (options.sort) url.searchParams.set("sort", options.sort);
  if (options.ascending !== undefined)
    url.searchParams.set("ascending", String(options.ascending));
  if (options.search_tags !== undefined)
    url.searchParams.set("search_tags", String(options.search_tags));
  if (options.search_profiles !== undefined)
    url.searchParams.set("search_profiles", String(options.search_profiles));
  if (options.recurrence)
    url.searchParams.set("recurrence", options.recurrence);
  if (options.exclude_tag_id) {
    options.exclude_tag_id.forEach((id) =>
      url.searchParams.append("exclude_tag_id", String(id)),
    );
  }
  if (options.optimized !== undefined)
    url.searchParams.set("optimized", String(options.optimized));

  const resp = await fetch(url, {
    headers: { accept: "application/json" },
    cache: "no-store",
  });

  if (!resp.ok) {
    console.error(`Public search failed: ${resp.status}`);
    throw new Error(`Public search failed: ${resp.status}`);
  }
  return await resp.json();
}
