import { db } from "investing-db";
import { nvstlyLeaders, nvstlyTrades } from "investing-db";
import { eq } from "drizzle-orm";
import { fetchJsonWithRetry, snippet } from "./http";

const NVSTLY_API = "https://db.nvstly.com/api";
const DEFAULT_NVSTLY_LIMIT = 100;
export const MAX_NVSTLY_SYNC = 200;
const TRADE_GAP_MS = 1000;

export interface NvstlyTrader {
  /** The unique identifier of the trader. */
  id: string;
  /** The name of the trader. */
  name: string;
  /** The rank of the trader among others. */
  rank: number;
  /** The reputation score of the trader. */
  rep: number;
  /** The total number of trades executed by the trader. */
  trades: number;
  /** The win rate percentage of the trader. */
  winRate: number;
  /** The total gain accumulated by the trader. */
  totalGain: number;
  /** The average return per trade for the trader. */
  avgReturn: number;
  /** An array of trades associated with the trader. */
  orders?: NvstlyTrade[];
  /** The broker associated with the trader. */
  broker?: string | null;
}

export interface NvstlyTrade {
  /** The stock symbol of the trade. */
  symbol: string;
  /** The type of trade: 'buy', 'sell', or 'short'. */
  type: "buy" | "sell" | "short";
  /** The price at which the trade was executed. */
  price: number;
  /** The timestamp of the trade in ISO 8601 format. */
  time: string;
  /** The profit on close in percentage, if the trade is closed. */
  gain?: number;
  /** The previous price on open, relevant for closed or short trades. */
  previousPrice?: number;
}

const NVSTLY_HEADERS: Record<string, string> = {
  accept: "application/json",
  "content-type": "application/json",
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  origin: "https://nvstly.com",
  referer: "https://nvstly.com/",
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function finiteNumber(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Maps one NVSTLY ranks row; returns null when id/name are missing. */
export function normalizeNvstlyLeader(raw: unknown): NvstlyTrader | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id.trim() : "";
  const name = typeof row.name === "string" ? row.name.trim() : "";
  if (!id || !name) return null;

  return {
    id,
    name,
    rank: Math.trunc(finiteNumber(row.rank)),
    rep: finiteNumber(row.rep),
    trades: Math.trunc(finiteNumber(row.trades)),
    winRate: finiteNumber(row.winRate),
    totalGain: finiteNumber(row.totalGain),
    avgReturn: finiteNumber(row.avgReturn),
    broker: typeof row.broker === "string" ? row.broker : null,
  };
}

async function nvstlyPost(path: string, body: Record<string, unknown>, label: string): Promise<unknown> {
  const { status, json, text } = await fetchJsonWithRetry(
    `${NVSTLY_API}${path}`,
    {
      method: "POST",
      headers: NVSTLY_HEADERS,
      body: JSON.stringify(body),
    },
    label,
  );

  if (status >= 400) {
    throw new Error(`${label} failed: HTTP ${status}${text ? ` — ${snippet(text)}` : ""}`);
  }

  return json;
}

/**
 * Fetches trader rankings from the NVSTLY API.
 * The upstream `limit` is advisory — the response is sliced client-side.
 */
export async function fetchNvstlyRankings(
  time = "1mo",
  limit = DEFAULT_NVSTLY_LIMIT,
): Promise<NvstlyTrader[]> {
  const safeLimit = Math.min(MAX_NVSTLY_SYNC, Math.max(1, Math.floor(limit)));
  const json = await nvstlyPost(
    "/market/ranks",
    { time, engines: ["stocks"], limit: safeLimit },
    "NVSTLY rankings fetch",
  );

  const rows =
    json && typeof json === "object" && Array.isArray((json as any).data)
      ? ((json as any).data as unknown[])
      : Array.isArray(json)
        ? (json as unknown[])
        : null;

  if (!rows) {
    throw new Error(
      `NVSTLY rankings fetch returned an unexpected shape: ${snippet(JSON.stringify(json ?? null))}`,
    );
  }

  if ((json as any)?.err === true) {
    throw new Error(`NVSTLY rankings fetch reported err=true: ${snippet(JSON.stringify(json))}`);
  }

  const traders = rows
    .map(normalizeNvstlyLeader)
    .filter((t): t is NvstlyTrader => t !== null)
    .slice(0, safeLimit);

  return traders;
}

/**
 * Fetches trader order flow from the NVSTLY API.
 */
export async function fetchNvstlyTrades(
  traderId: string,
  time: string = "1mo",
): Promise<NvstlyTrade[]> {
  const json = await nvstlyPost(
    "/accounts/trades",
    {
      id: traderId,
      filter: {
        frame: time,
        engines: ["options", "stocks", "crypto", "forex"],
      },
    },
    `NVSTLY trades for ${traderId}`,
  );

  const rows =
    json && typeof json === "object" && Array.isArray((json as any).data)
      ? ((json as any).data as any[])
      : [];

  return rows.map((trade) => {
    const closed = Boolean(trade.closed);
    const type: NvstlyTrade["type"] = trade.type === "short" ? "short" : closed ? "sell" : "buy";
    const price = finiteNumber(trade.price);
    const previousPrice = finiteNumber(trade.previousEntryPrice, Number.NaN);
    return {
      symbol: String(trade.symbol ?? ""),
      type,
      time: new Date(trade.lastModified ?? Date.now()).toISOString(),
      price: Number(price.toFixed(2)),
      ...((type === "short" || closed) && Number.isFinite(previousPrice)
        ? { previousPrice: Number(previousPrice.toFixed(2)) }
        : {}),
      ...(closed ? { gain: Math.floor(finiteNumber(trade.gain)) } : {}),
    };
  }).filter((t) => t.symbol);
}

/** Upserts ranking rows into `nvstly_leaders`. */
export async function saveNvstlyLeaders(traders: NvstlyTrader[]): Promise<number> {
  let saved = 0;
  const now = new Date();

  for (const trader of traders) {
    await db
      .insert(nvstlyLeaders)
      .values({
        id: trader.id,
        name: trader.name,
        rank: trader.rank,
        rep: trader.rep,
        trades: trader.trades,
        winRate: trader.winRate,
        totalGain: trader.totalGain,
        avgReturn: trader.avgReturn,
        broker: trader.broker || null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: nvstlyLeaders.id,
        set: {
          name: trader.name,
          rank: trader.rank,
          rep: trader.rep,
          trades: trader.trades,
          winRate: trader.winRate,
          totalGain: trader.totalGain,
          avgReturn: trader.avgReturn,
          broker: trader.broker || null,
          updatedAt: now,
        },
      });
    saved++;
  }

  return saved;
}

async function saveNvstlyTraderTrades(traderId: string, trades: NvstlyTrade[]): Promise<void> {
  await db.delete(nvstlyTrades).where(eq(nvstlyTrades.traderId, traderId));
  if (trades.length === 0) return;

  await db.insert(nvstlyTrades).values(
    trades.map((trade, index) => ({
      id: `${traderId}-${trade.symbol}-${trade.time}-${index}`,
      traderId,
      symbol: trade.symbol,
      type: trade.type,
      price: trade.price,
      previousPrice: trade.previousPrice ?? null,
      gain: trade.gain ?? null,
      time: new Date(trade.time),
      createdAt: new Date(),
    })),
  );
}

/**
 * Rankings-only sync for the admin top-traders table. Skips per-trader order
 * fetches so a sync stays inside Worker time/rate limits.
 */
export async function syncNvstlyLeaders(options: { time?: string; limit?: number } = {}) {
  const limit = Math.min(MAX_NVSTLY_SYNC, Math.max(1, Math.floor(options.limit ?? DEFAULT_NVSTLY_LIMIT)));
  console.log(`Starting NVSTLY rankings sync (up to ${limit})...`);

  const traders = await fetchNvstlyRankings(options.time ?? "1mo", limit);
  if (traders.length === 0) {
    console.log("NVSTLY rankings returned no traders");
    return { traders: 0, fetched: 0 };
  }

  const saved = await saveNvstlyLeaders(traders);
  console.log(`Saved ${saved} NVSTLY leaders`);
  return { traders: saved, fetched: traders.length };
}

/**
 * Full rankings + per-trader trades sync. Rate-limits between trade fetches.
 * Prefer {@link syncNvstlyLeaders} for the admin top-traders button.
 */
export async function syncCopyTradingLeadersOrders(options: { time?: string; limit?: number } = {}) {
  const limit = Math.min(MAX_NVSTLY_SYNC, Math.max(1, Math.floor(options.limit ?? DEFAULT_NVSTLY_LIMIT)));
  console.log("Starting NVSTLY sync - fetching leaders and trades...");

  const traders = await fetchNvstlyRankings(options.time ?? "1mo", limit);
  if (!traders.length) {
    console.log("Warning: No traders found from NVSTLY API");
    return [];
  }

  await saveNvstlyLeaders(traders);

  for (let i = 0; i < traders.length; i++) {
    const trader = traders[i];
    console.log(`Processing trader ${i + 1}/${traders.length}: ${trader.name} (Rank #${trader.rank})`);

    try {
      const trades = await fetchNvstlyTrades(trader.id, options.time ?? "1mo");
      traders[i].orders = trades;
      await saveNvstlyTraderTrades(trader.id, trades);
      console.log(`  ✓ Saved ${trades.length} trades for ${trader.name}`);
    } catch (error) {
      console.error(`  ✗ Error processing trader ${trader.name}:`, error);
      traders[i].orders = [];
    }

    if (i < traders.length - 1) {
      await sleep(TRADE_GAP_MS);
    }
  }

  console.log(`\n✓ Successfully synced ${traders.length} NVSTLY traders to database`);
  return traders;
}

/** @deprecated Use {@link fetchNvstlyRankings} / {@link fetchNvstlyTrades}. */
export const myLeadersAPI = {
  getTraderRankings: fetchNvstlyRankings,
  getTraderTrades: fetchNvstlyTrades,
};
