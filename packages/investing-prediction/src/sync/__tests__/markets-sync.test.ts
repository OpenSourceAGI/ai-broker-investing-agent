import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const saveMarkets = vi.fn(async () => undefined);
const syncPriceHistory = vi.fn(async () => ({ pricePoints: 3 }));

vi.mock("../../db/markets", () => ({
  saveMarkets: (...args: unknown[]) => saveMarkets(...args),
}));

vi.mock("../prices", () => ({
  syncPriceHistory: (...args: unknown[]) => syncPriceHistory(...args),
}));

import {
  mapWithConcurrency,
  syncAllMarkets,
  syncPriceHistoryForMarkets,
} from "../markets";
import { MARKET_PAGE_SIZE } from "../../api/markets";

function market(id: string) {
  return {
    id,
    question: `Q ${id}`,
    volume24hr: 1000,
    clobTokenIds: `["tok_${id}_abcdefghijk"]`,
  };
}

beforeEach(() => {
  saveMarkets.mockClear();
  syncPriceHistory.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("mapWithConcurrency", () => {
  it("never exceeds the concurrency cap", async () => {
    let inFlight = 0;
    let peak = 0;
    const items = Array.from({ length: 8 }, (_, i) => i);

    await mapWithConcurrency(items, 2, async (item) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight -= 1;
      return item * 2;
    });

    expect(peak).toBeLessThanOrEqual(2);
  });

  it("preserves result order", async () => {
    const results = await mapWithConcurrency([1, 2, 3], 2, async (n) => {
      await new Promise((r) => setTimeout(r, 4 - n));
      return n * 10;
    });
    expect(results).toEqual([10, 20, 30]);
  });
});

describe("syncPriceHistoryForMarkets", () => {
  it("skips markets without a valid token id", async () => {
    const result = await syncPriceHistoryForMarkets([
      { id: "bad", clobTokenIds: "[]" },
      market("good"),
    ]);

    expect(syncPriceHistory).toHaveBeenCalledTimes(1);
    expect(result.synced).toBe(1);
    expect(result.pricePoints).toBe(3);
  });
});

describe("syncAllMarkets", () => {
  it("saves each page before fetching the next (no full-catalog accumulate)", async () => {
    const page1 = Array.from({ length: MARKET_PAGE_SIZE }, (_, i) =>
      market(`p1-${i}`),
    );
    const page2 = Array.from({ length: 10 }, (_, i) => market(`p2-${i}`));
    let call = 0;
    const saveOrder: number[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const body = call === 0 ? page1 : call === 1 ? page2 : [];
        call += 1;
        return { ok: true, json: async () => body };
      }),
    );

    saveMarkets.mockImplementation(async (markets: any[]) => {
      saveOrder.push(markets.length);
    });

    const result = await syncAllMarkets(0, false, { maxWallTimeMs: 0 });

    expect(saveOrder).toEqual([MARKET_PAGE_SIZE, 10]);
    expect(result.markets).toBe(MARKET_PAGE_SIZE + 10);
    expect(result.pages).toBe(2);
    expect(result.pricePoints).toBe(0);
    expect(syncPriceHistory).not.toHaveBeenCalled();
  });

  it("stops early when the wall-time budget is exhausted", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () =>
          Array.from({ length: MARKET_PAGE_SIZE }, (_, i) => market(`w${i}`)),
      })),
    );

    saveMarkets.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });

    const result = await syncAllMarkets(500, false, { maxWallTimeMs: 10 });

    expect(result.stoppedEarly).toBe(true);
    expect(result.reason).toBe("wall_time_budget");
    expect(result.markets).toBeGreaterThan(0);
    // Must not keep fetching after the budget trips.
    expect(saveMarkets.mock.calls.length).toBe(1);
  });

  it("caps price-history work per page when enabled", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => [market("a"), market("b"), market("c")],
      })),
    );

    const result = await syncAllMarkets(3, true, {
      maxWallTimeMs: 0,
      priceHistoryConcurrency: 2,
    });

    expect(result.markets).toBe(3);
    expect(result.pricePoints).toBe(9);
    expect(syncPriceHistory).toHaveBeenCalledTimes(3);
  });
});
