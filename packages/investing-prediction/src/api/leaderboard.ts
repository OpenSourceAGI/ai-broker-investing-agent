import type { PolymarketCategory } from "../constants";

export type LeaderboardTimePeriod = "all" | "1d" | "7d" | "30d";

/** Most rows the data-api v2 leaderboard accepts per request. */
export const LEADERBOARD_PAGE_LIMIT = 1000;
/** Soft cap on how many rows one multi-page walk will collect. */
export const LEADERBOARD_MAX_ROWS = 5000;

const TIME_PERIODS: Record<string, "day" | "week" | "month" | "all"> = {
  all: "all",
  "1d": "day",
  "7d": "week",
  "30d": "month",
  day: "day",
  week: "week",
  month: "month",
};

/** Stable row shape used by sync/DB code (maps Polymarket data-api v2 fields). */
export interface LeaderboardEntry {
  proxyWallet: string;
  rank: number;
  userName: string | null;
  xUsername: string | null;
  verifiedBadge: boolean;
  profileImage: string | null;
  vol: number;
  pnl: number;
}

export interface LeaderboardPage {
  entries: LeaderboardEntry[];
  nextCursor: string | null;
  hasMore: boolean;
}

const LEADERBOARD_TIMEOUT_MS = 20_000;
const RATE_LIMIT_ATTEMPTS = 4;

function snippet(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 160 ? `${flat.slice(0, 160)}…` : flat;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * GETs JSON with a short timeout and retries on HTTP 429 using Retry-After
 * (or a small exponential backoff when the header is missing).
 */
export async function fetchJsonWithRetry(
  url: string | URL,
  init: RequestInit = {},
  label = "request",
): Promise<{ status: number; json: unknown; text: string }> {
  let lastStatus = 0;
  let lastText = "";

  for (let attempt = 1; attempt <= RATE_LIMIT_ATTEMPTS; attempt++) {
    let resp: Response;
    try {
      resp = await fetch(url, {
        ...init,
        headers: { accept: "application/json", ...(init.headers as Record<string, string> | undefined) },
        signal: init.signal ?? AbortSignal.timeout(LEADERBOARD_TIMEOUT_MS),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`${label} request failed: ${reason}`);
    }

    const text = await resp.text().catch(() => "");
    lastStatus = resp.status;
    lastText = text;

    if (resp.status === 429 && attempt < RATE_LIMIT_ATTEMPTS) {
      const retryAfter = Number(resp.headers.get("Retry-After") || "");
      const baseMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** (attempt - 1);
      await sleep(Math.min(30_000, baseMs));
      continue;
    }

    let json: unknown = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        if (resp.ok) {
          throw new Error(`${label} returned a non-JSON response: ${snippet(text)}`);
        }
      }
    }

    if (resp.status === 429) {
      throw new Error(`${label} rate limited after ${RATE_LIMIT_ATTEMPTS} attempts (HTTP 429)`);
    }

    return { status: resp.status, json, text };
  }

  throw new Error(`${label} failed: HTTP ${lastStatus}${lastText ? ` — ${snippet(lastText)}` : ""}`);
}

/**
 * Builds the data-api v2 leaderboard URL. v1 (`/v1/leaderboard`, offset paging,
 * upper-case enums) was retired; v2 uses snake_case params and cursor paging.
 */
export function buildLeaderboardUrl(
  options: {
    timePeriod?: LeaderboardTimePeriod | string;
    orderBy?: "VOL" | "PNL" | "VOLUME";
    limit?: number;
    /** @deprecated v2 is cursor-only; ignored. Kept so old callers type-check. */
    offset?: number;
    category?: PolymarketCategory | Lowercase<PolymarketCategory> | string;
    cursor?: string | null;
  } = {},
): URL {
  const {
    timePeriod = "all",
    orderBy = "VOL",
    limit = 20,
    category = "Overall",
    cursor,
  } = options;

  const url = new URL("https://data-api.polymarket.com/v2/leaderboard");

  // A cursor pins the board it was minted on; restating different params is a 400.
  if (cursor) {
    url.searchParams.set("cursor", cursor);
    return url;
  }

  const period = TIME_PERIODS[String(timePeriod).toLowerCase()] ?? "all";
  const safeLimit = Math.min(
    LEADERBOARD_PAGE_LIMIT,
    Math.max(1, Math.floor(Number(limit) || 1)),
  );
  const sortBy = orderBy === "PNL" ? "PNL" : "VOLUME";

  url.searchParams.set("time_period", period);
  url.searchParams.set("sort_by", sortBy);
  url.searchParams.set("limit", String(safeLimit));
  url.searchParams.set("category", String(category).toLowerCase());
  return url;
}

/** Maps one v2 (or legacy) leaderboard row into the stable entry shape. */
export function normalizeLeaderboardEntry(row: unknown): LeaderboardEntry | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const proxyWallet = String(r.user_id ?? r.proxyWallet ?? r.proxy_wallet ?? r.address ?? "").trim();
  if (!proxyWallet) return null;

  const rankRaw = r.rank;
  const rank =
    typeof rankRaw === "number"
      ? rankRaw
      : typeof rankRaw === "string"
        ? parseInt(rankRaw, 10)
        : 0;

  return {
    proxyWallet,
    rank: Number.isFinite(rank) ? rank : 0,
    userName: (r.user_name ?? r.userName ?? null) as string | null,
    xUsername: (r.x_username ?? r.xUsername ?? null) as string | null,
    verifiedBadge: Boolean(r.verified ?? r.verifiedBadge),
    profileImage: ((r.profile_image ?? r.profileImage) || null) as string | null,
    vol: Number(r.volume ?? r.vol ?? 0) || 0,
    pnl: Number(r.pnl ?? 0) || 0,
  };
}

function parseLeaderboardPage(json: unknown): LeaderboardPage {
  // v2 envelope: { data: [...], pagination: { has_more, next_cursor } }
  if (json && typeof json === "object" && Array.isArray((json as any).data)) {
    const body = json as { data: unknown[]; pagination?: Record<string, unknown> };
    const entries = body.data.map(normalizeLeaderboardEntry).filter((e): e is LeaderboardEntry => e !== null);
    const pagination = body.pagination ?? {};
    const nextCursor =
      typeof pagination.next_cursor === "string" && pagination.next_cursor
        ? pagination.next_cursor
        : null;
    const hasMore = Boolean(pagination.has_more) && nextCursor !== null;
    return { entries, nextCursor: hasMore ? nextCursor : null, hasMore };
  }

  // Legacy bare array (tests / older fixtures).
  if (Array.isArray(json)) {
    const entries = json.map(normalizeLeaderboardEntry).filter((e): e is LeaderboardEntry => e !== null);
    return { entries, nextCursor: null, hasMore: false };
  }

  return { entries: [], nextCursor: null, hasMore: false };
}

/**
 * Fetches one page of the Polymarket leaderboard, ranked by volume or PnL.
 * @returns Normalized leaderboard entries for the page
 * @throws Error if the API request fails or is rate-limited after retries
 */
export async function fetchLeaderboard(
  options: Parameters<typeof buildLeaderboardUrl>[0] = {},
): Promise<LeaderboardEntry[]> {
  const page = await fetchLeaderboardPage(options);
  return page.entries;
}

/** One cursor page of the leaderboard (entries + next cursor). */
export async function fetchLeaderboardPage(
  options: Parameters<typeof buildLeaderboardUrl>[0] = {},
): Promise<LeaderboardPage> {
  const { status, json, text } = await fetchJsonWithRetry(
    buildLeaderboardUrl(options),
    {},
    "Polymarket leaderboard",
  );

  if (status >= 400) {
    const errMsg =
      json && typeof json === "object" && typeof (json as any).error === "string"
        ? (json as any).error
        : snippet(text);
    throw new Error(`leaderboard fetch failed: ${status}${errMsg ? ` — ${errMsg}` : ""}`);
  }

  return parseLeaderboardPage(json);
}

/**
 * Fetches up to `limit` leaderboard entries, walking v2 cursor pages until the
 * board ends or the soft row cap is hit.
 */
export async function fetchLeaderboardPages(
  options: Omit<Parameters<typeof buildLeaderboardUrl>[0], "offset" | "cursor"> = {},
): Promise<LeaderboardEntry[]> {
  const total = Math.min(
    LEADERBOARD_MAX_ROWS,
    Math.max(1, Math.floor(Number(options.limit) || 20)),
  );
  const rows: LeaderboardEntry[] = [];
  let cursor: string | null = null;

  while (rows.length < total) {
    const pageSize = Math.min(LEADERBOARD_PAGE_LIMIT, total - rows.length);
    const page = await fetchLeaderboardPage(
      cursor
        ? { cursor }
        : { ...options, limit: pageSize },
    );
    if (page.entries.length === 0) break;
    rows.push(...page.entries);
    if (!page.hasMore || !page.nextCursor) break;
    cursor = page.nextCursor;
    // Be polite between pages even when not rate-limited.
    await sleep(50);
  }

  return rows.slice(0, total);
}

/**
 * Fetches top traders from Polymarket Analytics API sorted by overall gain.
 * @param limit - Maximum number of traders to retrieve (default: 50)
 * @returns Array of trader objects with performance metrics
 * @throws Error if the API request fails
 */
export async function fetchTopTraders(limit = 50) {
  const { status, json, text } = await fetchJsonWithRetry(
    "https://polymarketanalytics.com/api/traders-tag-performance",
    {
      method: "POST",
      headers: {
        accept: "*/*",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        tag: "Overall",
        sortColumn: "overall_gain",
        sortDirection: "DESC",
        minPnL: -4534159.552280787,
        maxPnL: 3203232.91229432,
        minActivePositions: 0,
        maxActivePositions: 38642,
        minWinAmount: 0,
        maxWinAmount: 20316723.043360095,
        minLossAmount: -20494980.369057264,
        maxLossAmount: 0,
        minWinRate: 0,
        maxWinRate: 100,
        minCurrentValue: 0,
        maxCurrentValue: 1000000000000,
        minTotalPositions: 1,
        maxTotalPositions: 56928,
      }),
    },
    "Polymarket analytics traders",
  );

  if (status >= 400) {
    throw new Error(`leaders fetch failed: ${status}${text ? ` — ${snippet(text)}` : ""}`);
  }

  // Handle both array (direct) and object { data: [...] } formats
  let traders: unknown[] = [];
  if (Array.isArray(json)) {
    traders = json;
  } else if (json && typeof json === "object" && Array.isArray((json as any).data)) {
    traders = (json as any).data;
  } else {
    console.error("Polymarket API returned non-array:", JSON.stringify(json));
    return [];
  }

  return traders.slice(0, limit);
}

/**
 * Fetches all positions for a specific trader from Polymarket Analytics API.
 * @param traderId - The unique identifier of the trader
 * @returns Array of position objects for the trader
 * @throws Error if the API request fails
 */
export async function fetchTraderPositions(traderId: string) {
  const { status, json, text } = await fetchJsonWithRetry(
    "https://polymarketanalytics.com/api/traders-positions",
    {
      method: "POST",
      headers: {
        accept: "*/*",
        "content-type": "application/json",
      },
      body: JSON.stringify({ trader_id: traderId }),
    },
    `Polymarket positions for ${traderId}`,
  );

  if (status >= 400) {
    throw new Error(`positions fetch failed: ${status}${text ? ` — ${snippet(text)}` : ""}`);
  }
  return json;
}

export interface TraderProfile {
  address: string;
  userName?: string;
  profileImage?: string;
  overallGain: number;
  winRate: number;
  totalProfit: number;
  totalLoss: number;
  totalPositions: number;
  activePositions: number;
  currentValue: number;
}

/**
 * Fetches profile stats for multiple traders from Polymarket Analytics API.
 * Uses the traders-tag-performance API to get bulk trader data.
 * @param addresses - Array of trader wallet addresses
 * @returns Map of address to trader profile data
 */
export async function fetchTraderProfiles(
  addresses: string[],
): Promise<Map<string, TraderProfile>> {
  const profileMap = new Map<string, TraderProfile>();

  if (addresses.length === 0) {
    return profileMap;
  }

  try {
    const traders = (await fetchTopTraders(500)) as any[];
    const addressSet = new Set(addresses.map((a) => a.toLowerCase()));

    for (const trader of traders) {
      const traderAddress =
        trader.proxy_wallet || trader.proxyWallet || trader.address || "";
      if (addressSet.has(String(traderAddress).toLowerCase())) {
        profileMap.set(String(traderAddress).toLowerCase(), {
          address: traderAddress,
          userName: trader.user_name || trader.userName,
          profileImage: trader.profile_image || trader.profileImage,
          overallGain: trader.overall_gain || trader.overallGain || 0,
          winRate: trader.win_rate || trader.winRate || 0,
          totalProfit: trader.win_amount || trader.winAmount || 0,
          totalLoss: trader.loss_amount || trader.lossAmount || 0,
          totalPositions: trader.total_positions || trader.totalPositions || 0,
          activePositions:
            trader.active_positions || trader.activePositions || 0,
          currentValue: trader.current_value || trader.currentValue || 0,
        });
      }
    }
  } catch (error) {
    console.error("Error fetching trader profiles:", error);
  }

  return profileMap;
}

/**
 * Activity types available from Polymarket Data API
 */
export type ActivityType =
  | "TRADE"
  | "SPLIT"
  | "MERGE"
  | "REDEEM"
  | "REWARD"
  | "CONVERSION"
  | "MAKER_REBATE";

/**
 * Options for fetching trader activity
 */
export interface FetchActivityOptions {
  user: string; // Trader wallet address (required)
  limit?: number; // Default: 100, Max: 500
  offset?: number; // Default: 0, Max: 10000
  market?: string[]; // Condition IDs to filter by
  type?: ActivityType[]; // Activity types to filter by
  start?: number; // Unix timestamp minimum
  end?: number; // Unix timestamp maximum
  sortBy?: "TIMESTAMP" | "TOKENS" | "CASH";
  sortDirection?: "ASC" | "DESC";
  side?: "BUY" | "SELL";
}

/**
 * Activity record from Polymarket Data API
 */
export interface TraderActivity {
  proxyWallet: string;
  timestamp: number; // Unix timestamp in seconds
  conditionId: string;
  type: ActivityType;
  size: string; // Number of tokens as string
  usdcSize: string; // USDC amount as string
  transactionHash: string;
  price?: string;
  asset?: string;
  side?: "BUY" | "SELL";
  outcomeIndex?: number;
  title?: string;
  slug?: string;
  icon?: string;
  eventSlug?: string;
  outcome?: string;
  name?: string;
  pseudonym?: string;
  bio?: string;
  profileImage?: string;
  profileImageOptimized?: string;
}

/**
 * Fetches on-chain activity for a specific trader from Polymarket Data API.
 * @param options - Configuration options for the activity query
 * @returns Array of activity objects for the trader
 * @throws Error if the API request fails
 */
export async function fetchTraderActivity(
  options: FetchActivityOptions,
): Promise<TraderActivity[]> {
  const {
    user,
    limit = 100,
    offset = 0,
    market,
    type,
    start,
    end,
    sortBy = "TIMESTAMP",
    sortDirection = "DESC",
    side,
  } = options;

  const url = new URL("https://data-api.polymarket.com/activity");
  url.searchParams.set("user", user);
  url.searchParams.set("limit", String(Math.min(limit, 500)));
  url.searchParams.set("offset", String(Math.min(offset, 10000)));
  url.searchParams.set("sortBy", sortBy);
  url.searchParams.set("sortDirection", sortDirection);

  if (market && market.length > 0) {
    url.searchParams.set("market", market.join(","));
  }
  if (type && type.length > 0) {
    url.searchParams.set("type", type.join(","));
  }
  if (start !== undefined) {
    url.searchParams.set("start", String(start));
  }
  if (end !== undefined) {
    url.searchParams.set("end", String(end));
  }
  if (side) {
    url.searchParams.set("side", side);
  }

  const { status, json, text } = await fetchJsonWithRetry(url, {}, `Activity fetch for ${user}`);
  if (status >= 400) {
    throw new Error(`Activity fetch failed for ${user}: ${status}${text ? ` — ${snippet(text)}` : ""}`);
  }

  return (Array.isArray(json) ? json : []) as TraderActivity[];
}

/**
 * Fetches all activity for a trader by paginating through all pages.
 * @param user - Trader wallet address
 * @param options - Additional fetch options
 * @param onProgress - Optional callback for progress updates
 * @returns Array of all activity objects for the trader
 */
export async function fetchAllTraderActivity(
  user: string,
  options: Omit<FetchActivityOptions, "user" | "offset"> = {},
  onProgress?: (fetched: number, total: number | null) => void,
): Promise<TraderActivity[]> {
  const allActivity: TraderActivity[] = [];
  let offset = 0;
  const limit = 500; // Max per request

  while (offset < 10000) {
    // API max offset is 10000
    const activities = await fetchTraderActivity({
      ...options,
      user,
      limit,
      offset,
    });

    if (activities.length === 0) {
      break;
    }

    allActivity.push(...activities);
    onProgress?.(allActivity.length, null);

    if (activities.length < limit) {
      // No more pages
      break;
    }

    offset += limit;

    // Small delay to avoid rate limiting
    await sleep(100);
  }

  return allActivity;
}
