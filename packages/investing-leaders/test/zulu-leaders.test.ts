import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const inserts = vi.hoisted(() => [] as Array<{ values: any; set: any }>);

vi.mock("investing-db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("investing-db")>();
  return {
    ...actual,
    db: {
      insert: () => {
        const entry: { values: any; set: any } = { values: null, set: null };
        return {
          values(values: any) {
            entry.values = values;
            return {
              onConflictDoUpdate({ set }: { set: any }) {
                entry.set = set;
                inserts.push(entry);
                return Promise.resolve();
              },
            };
          },
        };
      },
    },
  };
});

import {
  fetchZuluTraders,
  normalizeZuluTrader,
  saveZuluTraders,
  syncZuluTraders,
  MAX_ZULU_SYNC,
} from "investing-leaders";

/** connector-hub leader row. */
function hubLeader(id: number, overrides: Record<string, any> = {}) {
  return {
    id,
    leader_uuid: `uuid-${id}`,
    leader_display_name: `Leader ${id}`,
    leader_description: "Trend follower",
    aum: "1500.00",
    rank: id,
    platform: "MT5",
    act_platform: "eforex281",
    watcher_count: 4,
    rank_selection_data: { tier: "active", roiPct: 12.5, maxDrawdownPct: 8.2 },
    stats: {
      aum: 1500,
      all_time_profits: 220,
      net_pnl: 220,
      roi_1y: 18.4,
      roi_overall: 18.4,
      drawdown: 8.2,
      coppiers: 3,
      instruments: ["XAUUSD", "EURUSD"],
      rank: id,
    },
    copier: { active_copier_count: 2, total_copier_count: 3 },
    user: { iso2_country: "TH", created_at: "2026-01-01T00:00:00.000Z" },
    activity_status: {
      last_activity: "2026-12-11T14:10:05.435Z",
      timestamps: { created_at: "2026-12-06T19:22:15.261Z" },
    },
    ...overrides,
  };
}

/** Legacy top-traders list element. */
function listTrader(providerId: number, overrides: Record<string, any> = {}) {
  return {
    trader: {
      providerId,
      profile: {
        name: `Trader ${providerId}`,
        countryIsoCode: "IT",
        countryName: "Italy",
        brokerName: "Other brokers",
        leverage: 500,
        demo: false,
        pageVisits: 10,
        registrationDate: 1756969780000,
      },
      overallStats: {
        balance: 40777.3,
        followers: 632,
        roiAnnualized: -311.7,
        roiProfit: 50.21,
        zuluRank: 15,
        overallDrawDownInMoney: 1778.08,
        overallDrawDownPercent: 29.36,
        providerCurrencies: "USD/JPY,EUR/USD",
        lastOpenTradeDate: 1789152338000,
        currencyStats: [{ currencyName: "USD/JPY", totalCurrencyCount: 3649 }],
        timeframeStats: {
          "180": { winTrades: 98.4, trades: 3649, maxDrawDownPercent: 12.5, avgTradeSeconds: 61.6 },
        },
      },
      badges: { ea: true },
      ...overrides,
    },
  };
}

function envelope(data: unknown) {
  return { info: "OK", msg: { code: "SUCCESS", msg: "Request successful" }, data };
}

beforeEach(() => {
  inserts.length = 0;
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("normalizeZuluTrader", () => {
  const now = new Date("2026-10-13T00:00:00Z");

  it("maps a connector-hub leader", () => {
    const n = normalizeZuluTrader(hubLeader(3071), now)!;
    expect(n.row).toMatchObject({
      providerId: 3071,
      name: "Leader 3071",
      roiAnnualized: 18.4,
      roiProfit: 220,
      zuluRank: 3071,
      maxDrawdownPercent: 8.2,
      followers: 3,
      liveFollowers: 2,
      brokerName: "MT5",
      currencies: "XAUUSD,EURUSD",
      updatedAt: now,
    });
    expect(n.row.balance).toBe(1500);
    expect(n.row.lastOpenTradeDate).toEqual(new Date("2026-12-11T14:10:05.435Z"));
    expect(n.currencyStats).toEqual([]);
  });

  it("maps a legacy top-traders list element", () => {
    const n = normalizeZuluTrader(listTrader(430525), now)!;
    expect(n.row).toMatchObject({
      providerId: 430525,
      name: "Trader 430525",
      roiProfit: 50.21,
      zuluRank: 15,
      maxDrawdown: 1778.08,
      maxDrawdownPercent: 12.5,
      winRate: 98.4,
      totalTrades: 3649,
      avgTradeSeconds: 62,
      isEa: 1,
      demo: 0,
      updatedAt: now,
    });
    expect(n.currencyStats).toHaveLength(1);
  });

  it("returns null for an entry without a usable id", () => {
    expect(normalizeZuluTrader({ leader_display_name: "x" })).toBeNull();
    expect(normalizeZuluTrader({ trader: { profile: { name: "x" } } })).toBeNull();
    expect(normalizeZuluTrader(null)).toBeNull();
  });
});

describe("saveZuluTraders", () => {
  it("upserts valid traders, skips malformed ones and never writes providerId in the update set", async () => {
    const saved = await saveZuluTraders([hubLeader(1), { trader: {} }, hubLeader(2)], {
      currencyStats: false,
    });
    expect(saved).toBe(2);
    expect(inserts.map((i) => i.values.providerId)).toEqual([1, 2]);
    expect(inserts[0].set).not.toHaveProperty("providerId");
  });
});

describe("fetchZuluTraders", () => {
  it("reads connector-hub data and sends browser-like headers", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify(envelope([hubLeader(1)])), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const traders = await fetchZuluTraders({ limit: 10 });
    expect(traders).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(String(url)).toContain("client-api.zulutrade.com/connector-hub/leaders");
    expect(url.searchParams.get("limit")).toBe("10");
    const headers = init.headers as Record<string, string>;
    expect(headers["user-agent"]).toMatch(/Mozilla/);
    expect(headers.origin).toBe("https://www.zulutrade.com");
  });

  it("reports the HTTP status and a body snippet on failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Access denied", { status: 403 })));
    await expect(fetchZuluTraders()).rejects.toThrow(/HTTP 403 — Access denied/);
  });

  it("rejects an HTML bot-check page instead of saving nothing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>Just a moment...</html>", { status: 200 })),
    );
    await expect(fetchZuluTraders()).rejects.toThrow(/non-JSON/);
  });

  it("rejects a non-OK connector-hub info envelope", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ info: "NOK", msg: { msg: "forwardRequest exception" }, data: {} }), {
            status: 200,
          }),
      ),
    );
    await expect(fetchZuluTraders()).rejects.toThrow(/forwardRequest exception/);
  });

  it("rejects a JSON body without a data array", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(envelope({ error: "nope" })), { status: 200 })),
    );
    await expect(fetchZuluTraders()).rejects.toThrow(/unexpected shape/);
  });

  it("retries on 429 then succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("slow", { status: 429, headers: { "Retry-After": "0" } }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(envelope([hubLeader(9)])), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchZuluTraders()).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns an empty list when the board is empty", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(envelope([])), { status: 200 })),
    );
    expect(await fetchZuluTraders()).toEqual([]);
  });
});

describe("syncZuluTraders", () => {
  it("caps how many traders it writes", async () => {
    const many = Array.from({ length: MAX_ZULU_SYNC + 50 }, (_, i) => hubLeader(i + 1));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(envelope(many)), { status: 200 })),
    );
    const result = await syncZuluTraders({ limit: 10_000 });
    expect(result).toEqual({ traders: MAX_ZULU_SYNC, fetched: MAX_ZULU_SYNC });
    expect(inserts).toHaveLength(MAX_ZULU_SYNC);
  });

  it("honours a smaller limit", async () => {
    const many = Array.from({ length: 30 }, (_, i) => hubLeader(i + 1));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(envelope(many)), { status: 200 })),
    );
    expect((await syncZuluTraders({ limit: 5 })).traders).toBe(5);
  });

  it("returns zero when the board is empty", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(envelope([])), { status: 200 })),
    );
    expect(await syncZuluTraders()).toEqual({ traders: 0, fetched: 0 });
  });

  it("fails loudly when every returned trader is malformed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(envelope([{}, {}])), { status: 200 })),
    );
    await expect(syncZuluTraders()).rejects.toThrow(/none had a usable id/);
  });
});
