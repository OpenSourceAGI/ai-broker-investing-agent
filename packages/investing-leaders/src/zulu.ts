import { db } from "investing-db";
import { zuluTraders, zuluCurrencyStats } from "investing-db";
import { eq, desc, asc, sql } from "drizzle-orm";
import { fetchJsonWithRetry, snippet } from "./http";

// ============================================================================
// Fetching Functions
// ============================================================================

/**
 * ZuluTrade's public leaders API (post-2025 connector-hub). The old
 * `zulutrade-gateway/.../topTraders/...` routes 404; the leaders page talks to
 * `client-api.zulutrade.com/connector-hub/leaders`.
 */
const ZULU_API = "https://client-api.zulutrade.com";
const ZULU_LEADERS_PATH = "/connector-hub/leaders";

/** Most traders one list sync saves (one D1 upsert each). */
export const MAX_ZULU_SYNC = 200;
const DEFAULT_ZULU_SYNC = 100;

/**
 * Browser-like headers: Workers' fetch sends no User-Agent/Origin by default
 * and some Zulu edges reject those bare requests.
 */
const ZULU_HEADERS: Record<string, string> = {
  accept: "application/json, text/plain, */*",
  "accept-language": "en-US,en;q=0.9",
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  origin: "https://www.zulutrade.com",
  referer: "https://www.zulutrade.com/leaders",
};

function zuluUrl(path: string, query: Record<string, string | number | undefined> = {}): URL {
  const url = new URL(path, ZULU_API);
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === "") continue;
    url.searchParams.set(key, String(value));
  }
  return url;
}

/** GETs a ZuluTrade connector-hub URL and parses JSON. */
async function zuluGet(url: URL, label: string): Promise<unknown> {
  const { status, json, text } = await fetchJsonWithRetry(url, { headers: ZULU_HEADERS }, label);

  if (status >= 400) {
    throw new Error(`${label} failed: HTTP ${status}${text ? ` — ${snippet(text)}` : ""}`);
  }

  // connector-hub wraps payloads as { info, msg, data }.
  if (json && typeof json === "object" && "info" in (json as object)) {
    const body = json as { info?: string; msg?: unknown; data?: unknown };
    if (body.info && body.info !== "OK") {
      const msg =
        typeof body.msg === "object" && body.msg && "msg" in (body.msg as object)
          ? String((body.msg as { msg: unknown }).msg)
          : typeof body.msg === "string"
            ? body.msg
            : snippet(JSON.stringify(body));
      throw new Error(`${label} failed: ${msg}`);
    }
    return body.data;
  }

  return json;
}

/**
 * Fetches the public ZuluTrade leaders board. `limit` is applied server-side
 * when possible (`?limit=`), then sliced client-side as a backstop.
 */
export async function fetchZuluTraders(options: { limit?: number } = {}): Promise<any[]> {
  const limit = Math.min(
    MAX_ZULU_SYNC,
    Math.max(1, Math.floor(options.limit ?? DEFAULT_ZULU_SYNC)),
  );
  const data = await zuluGet(zuluUrl(ZULU_LEADERS_PATH, { limit }), "Zulu top traders fetch");

  if (!Array.isArray(data)) {
    throw new Error(
      `Zulu top traders fetch returned an unexpected shape (expected array): ${snippet(JSON.stringify(data ?? null))}`,
    );
  }

  return data.slice(0, limit);
}

/**
 * Best-effort detail refresh: connector-hub detail routes need auth, so re-read
 * the public list and keep the matching leaders.
 */
export async function fetchZuluTraderDetail(providerId: number) {
  const leaders = await fetchZuluTraders({ limit: MAX_ZULU_SYNC });
  const match = leaders.find((row) => Number(row?.id) === providerId);
  if (!match) {
    throw new Error(`Zulu trader ${providerId} detail fetch: not found on public leaders board`);
  }
  return match;
}

// ============================================================================
// Normalization
// ============================================================================

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function date(value: unknown): Date | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return new Date(value);
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? new Date(parsed) : null;
  }
  return null;
}

function pickAum(raw: any): number {
  if (typeof raw?.aum === "number") return raw.aum;
  if (typeof raw?.aum === "string") {
    const n = Number(raw.aum);
    return Number.isFinite(n) ? n : 0;
  }
  return num(raw?.stats?.aum);
}

export interface NormalizedZuluTrader {
  row: typeof zuluTraders.$inferInsert & { providerId: number };
  currencyStats: any[];
}

/**
 * Maps one connector-hub leader (or a legacy gateway list/detail element) into
 * a `zulu_traders` row. Returns null for entries without a stable numeric id
 * so one malformed row cannot abort the whole sync.
 */
export function normalizeZuluTrader(raw: any, now = new Date()): NormalizedZuluTrader | null {
  // Legacy gateway shape: { trader: { providerId, profile, overallStats, ... } }
  if (raw?.trader && typeof raw.trader === "object") {
    return normalizeLegacyZuluTrader(raw, now);
  }
  if (raw?.providerId && raw?.profile) {
    return normalizeLegacyZuluTrader(raw, now);
  }

  const providerId = raw?.id;
  if (typeof providerId !== "number" || !Number.isFinite(providerId)) return null;

  const stats = raw.stats && typeof raw.stats === "object" ? raw.stats : {};
  const rankData =
    raw.rank_selection_data && typeof raw.rank_selection_data === "object"
      ? raw.rank_selection_data
      : {};
  const user = raw.user && typeof raw.user === "object" ? raw.user : {};
  const copier = raw.copier && typeof raw.copier === "object" ? raw.copier : {};
  const activity = raw.activity_status && typeof raw.activity_status === "object" ? raw.activity_status : {};
  const name =
    (typeof raw.leader_display_name === "string" && raw.leader_display_name) ||
    (typeof user.username === "string" && user.username) ||
    `Leader ${providerId}`;

  const instruments = Array.isArray(stats.instruments) ? stats.instruments : [];

  return {
    row: {
      providerId,
      name,
      strategyDesc:
        (typeof raw.leader_description === "string" && raw.leader_description) ||
        (typeof raw.strategy_detail?.leader_description === "string" &&
          raw.strategy_detail.leader_description) ||
        null,
      countryCode: typeof user.iso2_country === "string" ? user.iso2_country : null,
      countryName: null,
      brokerName:
        (typeof raw.platform === "string" && raw.platform) ||
        (typeof raw.act_platform === "string" && raw.act_platform) ||
        null,
      balance: pickAum(raw),
      equity: pickAum(raw),
      followers: num(copier.total_copier_count ?? copier.active_copier_count ?? stats.coppiers),
      liveFollowers: num(copier.active_copier_count),
      roiAnnualized: num(stats.roi_1y ?? stats.roi_overall ?? rankData.roiPct),
      roiProfit: num(stats.all_time_profits ?? stats.net_pnl ?? rankData.roiPct),
      zuluRank: num(raw.rank ?? stats.rank),
      bestTrade: 0,
      worstTrade: 0,
      profitableTrades: 0,
      losingTrades: 0,
      avgDrawdown: num(stats.drawdown ?? rankData.maxDrawdownPct),
      maxDrawdown: num(stats.drawdown ?? rankData.maxDrawdownPct),
      maxDrawdownPercent: num(rankData.maxDrawdownPct ?? stats.drawdown),
      leverage: 0,
      isEa: 0,
      currencies: instruments
        .map((item: unknown) => (typeof item === "string" ? item : (item as any)?.symbol))
        .filter(Boolean)
        .join(","),
      weeks: 0,
      demo: String(raw.platform ?? "").toUpperCase() === "DEMO" ? 1 : 0,
      avgTradeSeconds: 0,
      avgPnlPerTrade: 0,
      winRate: 0,
      totalTrades: 0,
      pageVisits: num(raw.watcher_count),
      includedInWatchlist: num(raw.watcher_count),
      registrationDate: date(activity?.timestamps?.created_at ?? user.created_at),
      lastOpenTradeDate: date(activity?.last_activity ?? activity?.timestamps?.last_outgoing),
      updatedAt: now,
    },
    currencyStats: [],
  };
}

/** Legacy gateway list/detail shape kept so older fixtures still normalize. */
function normalizeLegacyZuluTrader(raw: any, now: Date): NormalizedZuluTrader | null {
  const PREFERRED_TIMEFRAMES = ["180", "365", "10000", "90", "30"];
  const trader = raw?.trader && typeof raw.trader === "object" ? raw.trader : raw;
  const providerId = trader?.providerId ?? trader?.profile?.id;
  const profile = trader?.profile;
  if (typeof providerId !== "number" || !Number.isFinite(providerId) || !profile) return null;

  const stats = trader.overallStats ?? {};
  const timeframeStats = trader.timeframeStats ?? stats.timeframeStats;
  let tf: Record<string, any> = {};
  if (timeframeStats && typeof timeframeStats === "object") {
    const byId = timeframeStats as Record<string, any>;
    for (const id of PREFERRED_TIMEFRAMES) {
      if (byId[id] && typeof byId[id] === "object") {
        tf = byId[id];
        break;
      }
    }
    if (!Object.keys(tf).length) {
      const first = Object.values(byId)[0];
      tf = first && typeof first === "object" ? first : {};
    }
  }
  const currencyStats = Array.isArray(trader.currencyStats)
    ? trader.currencyStats
    : Array.isArray(stats.currencyStats)
      ? stats.currencyStats
      : [];

  return {
    row: {
      providerId,
      name: profile.name ?? null,
      strategyDesc: profile.strategyDesc || null,
      countryCode: profile.countryIsoCode ?? null,
      countryName: profile.countryName ?? null,
      brokerName: profile.brokerName ?? null,
      balance: num(stats.balance),
      equity: num(stats.equity),
      followers: num(stats.followers),
      liveFollowers: num(stats.liveFollowers),
      roiAnnualized: num(stats.roiAnnualized),
      roiProfit: num(stats.roiProfit),
      zuluRank: num(stats.zuluRank),
      bestTrade: num(stats.bestTrade),
      worstTrade: num(stats.worstTrade),
      profitableTrades: num(stats.profitableTrades),
      losingTrades: num(stats.losingTrades),
      avgDrawdown: num(stats.avgDrawdown),
      maxDrawdown: num(stats.overallDrawDownInMoney ?? stats.overallDrawDownMoney),
      maxDrawdownPercent: num(tf.maxDrawDownPercent ?? stats.overallDrawDownPercent),
      leverage: num(profile.leverage),
      isEa: trader.badges?.ea || trader.badges?.isEa || profile.ea ? 1 : 0,
      currencies: typeof stats.providerCurrencies === "string" ? stats.providerCurrencies : "",
      weeks: num(stats.weeks),
      demo: profile.demo ? 1 : 0,
      avgTradeSeconds: Math.round(num(tf.avgTradeSeconds)),
      avgPnlPerTrade: num(tf.avgPnlPerTrade),
      winRate: num(tf.winTrades),
      totalTrades: num(tf.trades),
      pageVisits: num(profile.pageVisits),
      includedInWatchlist: num(stats.includedInWatchlist),
      registrationDate: date(profile.registrationDate),
      lastOpenTradeDate: date(stats.lastOpenTradeDate),
      updatedAt: now,
    },
    currencyStats,
  };
}

// ============================================================================
// Database Operations
// ============================================================================

/**
 * Upserts traders into `zulu_traders`, skipping malformed entries. Currency
 * stats cost one query per instrument, so the bulk list sync turns them off
 * to stay inside D1's per-invocation query limit.
 *
 * @returns how many traders were saved
 */
export async function saveZuluTraders(
  traders: any[],
  options: { currencyStats?: boolean } = {},
): Promise<number> {
  const now = new Date();
  let saved = 0;

  for (const raw of traders) {
    const normalized = normalizeZuluTrader(raw, now);
    if (!normalized) continue;
    const { providerId: _id, ...set } = normalized.row;

    await db
      .insert(zuluTraders)
      .values(normalized.row)
      .onConflictDoUpdate({ target: zuluTraders.providerId, set });
    saved++;

    if (options.currencyStats !== false && normalized.currencyStats.length > 0) {
      await saveZuluCurrencyStats(normalized.row.providerId, normalized.currencyStats);
    }
  }

  return saved;
}

export async function saveZuluCurrencyStats(providerId: number, stats: any[]) {
  const now = Date.now();

  for (const stat of stats) {
    if (!stat?.currencyName) continue;
    const id = `${providerId}-${stat.currencyName}`;

    await db
      .insert(zuluCurrencyStats)
      .values({
        id,
        providerId,
        currencyName: stat.currencyName,
        totalCount: stat.totalCurrencyCount || 0,
        winCount: stat.currencyWinCount || 0,
        winPercent: stat.currencyWinPercent || 0,
        totalBuyCount: stat.totalCurrencyBuyCount || 0,
        totalSellCount: stat.totalCurrencySellCount || 0,
        pips: stat.pips || 0,
        createdAt: new Date(now),
      })
      .onConflictDoUpdate({
        target: zuluCurrencyStats.id,
        set: {
          totalCount: stat.totalCurrencyCount || 0,
          winCount: stat.currencyWinCount || 0,
          winPercent: stat.currencyWinPercent || 0,
          totalBuyCount: stat.totalCurrencyBuyCount || 0,
          totalSellCount: stat.totalCurrencySellCount || 0,
          pips: stat.pips || 0,
        },
      });
  }
}

// ============================================================================
// Query Functions
// ============================================================================

export async function getZuluTraders(limit = 50) {
  return await db
    .select()
    .from(zuluTraders)
    .orderBy(desc(zuluTraders.roiAnnualized))
    .limit(limit);
}

export async function getZuluTraderById(providerId: number) {
  const trader = await db
    .select()
    .from(zuluTraders)
    .where(eq(zuluTraders.providerId, providerId))
    .limit(1);

  if (trader.length === 0) return null;

  const currencies = await db
    .select()
    .from(zuluCurrencyStats)
    .where(eq(zuluCurrencyStats.providerId, providerId));

  return {
    ...trader[0],
    currencyStats: currencies,
  };
}

export async function getZuluTopByRank(limit = 50) {
  return await db
    .select()
    .from(zuluTraders)
    // Unranked traders are stored as 0; keep them after every ranked one.
    .orderBy(sql`case when ${zuluTraders.zuluRank} > 0 then 0 else 1 end`, asc(zuluTraders.zuluRank))
    .limit(limit);
}

export async function searchZuluTraders(filters: any) {
  let query = db.select().from(zuluTraders);

  if (filters.minRoi) {
    query = query.where(
      sql`${zuluTraders.roiAnnualized} >= ${filters.minRoi}`,
    ) as any;
  }
  if (filters.minWinRate) {
    query = query.where(
      sql`${zuluTraders.winRate} >= ${filters.minWinRate}`,
    ) as any;
  }
  if (filters.maxDrawdown) {
    query = query.where(
      sql`${zuluTraders.maxDrawdownPercent} <= ${filters.maxDrawdown}`,
    ) as any;
  }
  if (filters.isEa !== undefined) {
    query = query.where(eq(zuluTraders.isEa, filters.isEa ? 1 : 0)) as any;
  }

  return await query
    .orderBy(desc(zuluTraders.roiAnnualized))
    .limit(filters.limit || 50);
}

// ============================================================================
// Main Sync Functions
// ============================================================================

export async function syncZuluTraders(options: { limit?: number } = {}) {
  const limit = Math.min(MAX_ZULU_SYNC, Math.max(1, Math.floor(options.limit ?? DEFAULT_ZULU_SYNC)));
  console.log(`Starting Zulu sync (up to ${limit} traders)...`);

  const fetched = await fetchZuluTraders({ limit });
  if (fetched.length === 0) {
    console.log("Zulu leaders board returned no traders");
    return { traders: 0, fetched: 0 };
  }

  const saved = await saveZuluTraders(fetched, { currencyStats: false });

  console.log(`Saved ${saved} of ${fetched.length} Zulu traders`);
  if (saved === 0) {
    throw new Error(`ZuluTrade returned ${fetched.length} traders but none had a usable id`);
  }

  return { traders: saved, fetched: fetched.length };
}

export async function syncZuluTraderDetails(providerIds: number[]) {
  console.log(`Syncing details for ${providerIds.length} traders...`);

  const wanted = new Set(providerIds);
  const leaders = await fetchZuluTraders({ limit: MAX_ZULU_SYNC });
  const details = leaders.filter((row) => wanted.has(Number(row?.id)));
  const saved = details.length > 0 ? await saveZuluTraders(details, { currencyStats: false }) : 0;

  console.log(`Saved ${saved} trader details`);
  return { details: saved };
}
