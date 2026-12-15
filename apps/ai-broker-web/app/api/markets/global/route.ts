import { NextRequest, NextResponse } from "next/server";
import { getRealTimeData, getHistoricalData } from "investing-live-data";
import { db } from "@/lib/db";
import { dukascopyIndexCache } from "investing-db";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Cache TTL in milliseconds (5 minutes)
const CACHE_TTL = 5 * 60 * 1000;

// Map of Dukascopy symbols to display info. Every symbol must be a
// dukascopy-node `Instrument` key, or the fetch throws (it has no India index).
const GLOBAL_INDICES = [
  { symbol: "usa30idxusd", name: "Dow Jones", country: "USA", countryCode: "US" },
  { symbol: "usa500idxusd", name: "S&P 500", country: "USA", countryCode: "US" },
  { symbol: "usatechidxusd", name: "Nasdaq 100", country: "USA", countryCode: "US" },
  { symbol: "ussc2000idxusd", name: "Russell 2000", country: "USA", countryCode: "US" },
  { symbol: "volidxusd", name: "VIX", country: "USA", countryCode: "US" },
  { symbol: "gbridxgbp", name: "FTSE 100", country: "UK", countryCode: "GB" },
  { symbol: "deuidxeur", name: "DAX 40", country: "Germany", countryCode: "DE" },
  { symbol: "fraidxeur", name: "CAC 40", country: "France", countryCode: "FR" },
  { symbol: "eusidxeur", name: "Euro Stoxx 50", country: "Europe", countryCode: "EU" },
  { symbol: "jpnidxjpy", name: "Nikkei 225", country: "Japan", countryCode: "JP" },
  { symbol: "hkgidxhkd", name: "Hang Seng", country: "Hong Kong", countryCode: "HK" },
  { symbol: "chiidxusd", name: "China A50", country: "China", countryCode: "CN" },
  { symbol: "ausidxaud", name: "ASX 200", country: "Australia", countryCode: "AU" },
  { symbol: "cheidxchf", name: "SMI", country: "Switzerland", countryCode: "CH" },
  { symbol: "espidxeur", name: "IBEX 35", country: "Spain", countryCode: "ES" },
  { symbol: "itaidxeur", name: "FTSE MIB", country: "Italy", countryCode: "IT" },
  { symbol: "nldidxeur", name: "AEX", country: "Netherlands", countryCode: "NL" },
  { symbol: "soaidxzar", name: "JSE Top 40", country: "South Africa", countryCode: "ZA" },
  { symbol: "sgdidxsgd", name: "STI", country: "Singapore", countryCode: "SG" },
];

type CachedIndex = {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  price: number;
  dailyChange: number;
  dailyChangePercent: number;
  chartData: number[];
  volume: number;
  monthlyChangePercent: number;
  yearlyChangePercent: number;
};

function rowToCachedIndex(data: {
  symbol: string;
  name: string;
  country: string;
  countryCode: string;
  price: number;
  dailyChange: number;
  dailyChangePercent: number;
  chartData: string;
  volume: number | null;
  monthlyChangePercent: number | null;
  yearlyChangePercent: number | null;
}): CachedIndex {
  return {
    id: data.symbol,
    name: data.name,
    country: data.country,
    countryCode: data.countryCode,
    price: data.price,
    dailyChange: data.dailyChange,
    dailyChangePercent: data.dailyChangePercent,
    chartData: JSON.parse(data.chartData),
    volume: data.volume || 0,
    monthlyChangePercent: data.monthlyChangePercent || 0,
    yearlyChangePercent: data.yearlyChangePercent || 0,
  };
}

/**
 * Fetch index data from cache. Fresh rows win; when `allowStale` is set, any
 * cached row is returned so a Dukascopy outage does not blank the markets UI.
 */
async function getCachedIndexData(
  symbol: string,
  { allowStale = false }: { allowStale?: boolean } = {},
): Promise<CachedIndex | null> {
  try {
    const cached = await db.select().from(dukascopyIndexCache).where(eq(dukascopyIndexCache.symbol, symbol)).limit(1);

    if (cached.length === 0) {
      return null;
    }

    const data = cached[0];
    const now = Date.now();
    const lastFetched = data.lastFetched.getTime();
    const isFresh = now - lastFetched < CACHE_TTL;

    if (isFresh || allowStale) {
      return rowToCachedIndex(data);
    }

    return null;
  } catch (error) {
    console.warn(`Error reading cache for ${symbol}:`, error);
    return null;
  }
}

/**
 * Save index data to cache
 */
async function saveIndexToCache(indexData: CachedIndex) {
  try {
    const now = new Date();
    await db.insert(dukascopyIndexCache).values({
      symbol: indexData.id,
      name: indexData.name,
      country: indexData.country,
      countryCode: indexData.countryCode,
      price: indexData.price,
      dailyChange: indexData.dailyChange,
      dailyChangePercent: indexData.dailyChangePercent,
      volume: indexData.volume,
      monthlyChangePercent: indexData.monthlyChangePercent,
      yearlyChangePercent: indexData.yearlyChangePercent,
      chartData: JSON.stringify(indexData.chartData),
      lastFetched: now,
      createdAt: now,
      updatedAt: now,
    }).onConflictDoUpdate({
      target: dukascopyIndexCache.symbol,
      set: {
        name: indexData.name,
        country: indexData.country,
        countryCode: indexData.countryCode,
        price: indexData.price,
        dailyChange: indexData.dailyChange,
        dailyChangePercent: indexData.dailyChangePercent,
        volume: indexData.volume,
        monthlyChangePercent: indexData.monthlyChangePercent,
        yearlyChangePercent: indexData.yearlyChangePercent,
        chartData: JSON.stringify(indexData.chartData),
        lastFetched: now,
        updatedAt: now,
      },
    });
  } catch (error) {
    console.warn(`Error saving cache for ${indexData.id}:`, error);
  }
}

async function fetchFreshIndex(
  index: (typeof GLOBAL_INDICES)[number],
  now: Date,
  oneMonthAgo: Date,
  oneYearAgo: Date,
): Promise<CachedIndex | null> {
  const realtimeResult = await getRealTimeData({
    instrument: index.symbol,
    timeframe: "m15",
    last: 20,
  });

  if (
    !realtimeResult.success ||
    !realtimeResult.data ||
    !Array.isArray(realtimeResult.data) ||
    realtimeResult.data.length === 0
  ) {
    return null;
  }

  const realtimeData = realtimeResult.data as any[];
  const latestCandle = realtimeData[realtimeData.length - 1];
  const currentPrice = latestCandle.close;

  const previousPrice = realtimeData[0].open;
  const dailyChange = currentPrice - previousPrice;
  const dailyChangePercent = (dailyChange / previousPrice) * 100;
  const chartData = realtimeData.map((candle: any) => candle.close);

  let monthlyChangePercent = 0;
  try {
    const monthlyResult = await getHistoricalData({
      instrument: index.symbol,
      dates: { from: oneMonthAgo, to: now },
      timeframe: "d1",
    });

    if (
      monthlyResult.success &&
      monthlyResult.data &&
      Array.isArray(monthlyResult.data) &&
      monthlyResult.data.length > 0
    ) {
      const monthlyData = monthlyResult.data as any[];
      const monthAgoPrice = monthlyData[0].open;
      monthlyChangePercent = ((currentPrice - monthAgoPrice) / monthAgoPrice) * 100;
    }
  } catch {
    // Optional enrichment — keep the index without monthly change.
  }

  let yearlyChangePercent = 0;
  try {
    const yearlyResult = await getHistoricalData({
      instrument: index.symbol,
      dates: { from: oneYearAgo, to: now },
      timeframe: "d1",
    });

    if (
      yearlyResult.success &&
      yearlyResult.data &&
      Array.isArray(yearlyResult.data) &&
      yearlyResult.data.length > 0
    ) {
      const yearlyData = yearlyResult.data as any[];
      const yearAgoPrice = yearlyData[0].open;
      yearlyChangePercent = ((currentPrice - yearAgoPrice) / yearAgoPrice) * 100;
    }
  } catch {
    // Optional enrichment — keep the index without yearly change.
  }

  const indexData: CachedIndex = {
    id: index.symbol,
    name: index.name,
    country: index.country,
    countryCode: index.countryCode,
    price: currentPrice,
    dailyChange,
    dailyChangePercent,
    chartData,
    volume: latestCandle.volume || 0,
    monthlyChangePercent,
    yearlyChangePercent,
  };

  await saveIndexToCache(indexData);
  return indexData;
}

/**
 * GET /api/markets/global
 * Fetch real-time global market indices data from Dukascopy with database caching.
 * A Dukascopy failure must never 500 the whole endpoint — serve stale cache or omit
 * the index instead.
 */
export async function GET(_request: NextRequest) {
  const now = new Date();
  const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const oneYearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);

  // allSettled so one unexpected throw cannot reject the whole markets payload.
  const settled = await Promise.allSettled(
    GLOBAL_INDICES.map(async (index) => {
      const cachedData = await getCachedIndexData(index.symbol);
      if (cachedData) {
        return cachedData;
      }

      try {
        const fresh = await fetchFreshIndex(index, now, oneMonthAgo, oneYearAgo);
        if (fresh) {
          return fresh;
        }
      } catch (error) {
        console.warn(`Error fetching ${index.symbol}:`, error);
      }

      // Prefer a stale row over dropping the index when Dukascopy is down.
      return getCachedIndexData(index.symbol, { allowStale: true });
    }),
  );

  const validResults = settled
    .map((result) => (result.status === "fulfilled" ? result.value : null))
    .filter((r): r is CachedIndex => r !== null && r.price > 0);

  return NextResponse.json({
    success: true,
    data: validResults,
    timestamp: new Date().toISOString(),
    cached: validResults.length > 0,
  });
}
