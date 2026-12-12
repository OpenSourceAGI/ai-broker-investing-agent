import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchAllMarkets,
  forEachMarketPage,
  MARKET_PAGE_SIZE,
} from "../markets";

function market(id: string, volume = 1000) {
  return {
    id,
    question: `Q ${id}`,
    volume24hr: volume,
    clobTokenIds: `["token_${id}_abcdefghij"]`,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("forEachMarketPage", () => {
  it("streams pages without requiring the caller to accumulate", async () => {
    const pages = [
      Array.from({ length: MARKET_PAGE_SIZE }, (_, i) => market(`a${i}`)),
      Array.from({ length: 40 }, (_, i) => market(`b${i}`)),
    ];
    let call = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const body = pages[call++] ?? [];
        return {
          ok: true,
          json: async () => body,
        };
      }),
    );

    const seenLengths: number[] = [];
    const result = await forEachMarketPage({
      onPage: async (page) => {
        seenLengths.push(page.length);
      },
    });

    expect(seenLengths).toEqual([MARKET_PAGE_SIZE, 40]);
    expect(result).toEqual({ pages: 2, markets: 140, stoppedEarly: false });
  });

  it("honors maxMarkets mid-page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () =>
          Array.from({ length: MARKET_PAGE_SIZE }, (_, i) => market(`m${i}`)),
      })),
    );

    const seen: number[] = [];
    const result = await forEachMarketPage({
      maxMarkets: 25,
      onPage: async (page) => {
        seen.push(page.length);
      },
    });

    expect(seen).toEqual([25]);
    expect(result.markets).toBe(25);
    expect(result.stoppedEarly).toBe(false);
  });

  it("stops when the handler returns { stop: true }", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () =>
          Array.from({ length: MARKET_PAGE_SIZE }, (_, i) => market(`s${i}`)),
      })),
    );

    const result = await forEachMarketPage({
      onPage: async () => ({ stop: true }),
    });

    expect(result.pages).toBe(1);
    expect(result.markets).toBe(MARKET_PAGE_SIZE);
    expect(result.stoppedEarly).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("retries transient fetch failures then continues", async () => {
    let attempt = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        attempt += 1;
        if (attempt === 1) {
          throw new Error("network blip");
        }
        return {
          ok: true,
          json: async () => [market("ok")],
        };
      }),
    );

    const result = await forEachMarketPage({
      onPage: async () => undefined,
    });

    expect(result.markets).toBe(1);
    expect(result.stoppedEarly).toBe(false);
    expect(attempt).toBe(2);
  });
});

describe("fetchAllMarkets", () => {
  it("still materializes for callers that need the full array", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => [market("1"), market("2")],
      })),
    );

    const markets = await fetchAllMarkets("volume24hr", 10);
    expect(markets.map((m: any) => m.id)).toEqual(["1", "2"]);
  });
});
