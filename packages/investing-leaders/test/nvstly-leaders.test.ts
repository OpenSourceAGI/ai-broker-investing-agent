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
      delete: () => ({
        where: () => Promise.resolve(),
      }),
    },
  };
});

import {
  fetchNvstlyRankings,
  fetchNvstlyTrades,
  normalizeNvstlyLeader,
  saveNvstlyLeaders,
  syncNvstlyLeaders,
  MAX_NVSTLY_SYNC,
} from "investing-leaders";

function rankRow(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    name: `Trader ${id}`,
    rank: 1,
    rep: 10,
    trades: 16,
    winRate: 87.5,
    totalGain: 331.2,
    avgReturn: 20.7,
    ...overrides,
  };
}

beforeEach(() => {
  inserts.length = 0;
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("normalizeNvstlyLeader", () => {
  it("maps ranking fields without flooring gains away", () => {
    expect(normalizeNvstlyLeader(rankRow("a", { totalGain: 331.2, winRate: 69.23 }))).toMatchObject({
      id: "a",
      name: "Trader a",
      totalGain: 331.2,
      winRate: 69.23,
      trades: 16,
    });
  });

  it("returns null without id or name", () => {
    expect(normalizeNvstlyLeader({ name: "x" })).toBeNull();
    expect(normalizeNvstlyLeader({ id: "x" })).toBeNull();
    expect(normalizeNvstlyLeader(null)).toBeNull();
  });
});

describe("fetchNvstlyRankings", () => {
  it("POSTs to /market/ranks and slices to the requested limit", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [rankRow("1"), rankRow("2"), rankRow("3"), rankRow("4")],
            err: false,
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const traders = await fetchNvstlyRankings("1mo", 2);
    expect(traders).toHaveLength(2);
    expect(traders.map((t) => t.id)).toEqual(["1", "2"]);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://db.nvstly.com/api/market/ranks");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      time: "1mo",
      engines: ["stocks"],
      limit: 2,
    });
  });

  it("throws on HTTP errors instead of swallowing them", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 503 })));
    await expect(fetchNvstlyRankings()).rejects.toThrow(/HTTP 503/);
  });

  it("throws on an unexpected body shape", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ err: false }), { status: 200 })),
    );
    await expect(fetchNvstlyRankings()).rejects.toThrow(/unexpected shape/);
  });

  it("throws when the API sets err=true", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ data: [rankRow("1")], err: true }), { status: 200 }),
      ),
    );
    await expect(fetchNvstlyRankings()).rejects.toThrow(/err=true/);
  });

  it("retries on 429 then succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("slow", { status: 429, headers: { "Retry-After": "0" } }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [rankRow("9")], err: false }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchNvstlyRankings()).toEqual([expect.objectContaining({ id: "9" })]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns an empty list for a valid empty board", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ data: [], err: false }), { status: 200 })),
    );
    expect(await fetchNvstlyRankings()).toEqual([]);
  });

  it("skips malformed rows inside an otherwise valid payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ data: [{ name: "no-id" }, rankRow("ok"), { id: "x" }], err: false }),
            { status: 200 },
          ),
      ),
    );
    expect(await fetchNvstlyRankings()).toEqual([expect.objectContaining({ id: "ok" })]);
  });
});

describe("fetchNvstlyTrades", () => {
  it("maps closed/short trades", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              data: [
                {
                  symbol: "AAPL",
                  type: "long",
                  closed: true,
                  price: 190.123,
                  previousEntryPrice: 180.5,
                  gain: 5.9,
                  lastModified: "2026-01-02T00:00:00.000Z",
                },
                {
                  symbol: "TSLA",
                  type: "short",
                  closed: false,
                  price: 250,
                  previousEntryPrice: 260,
                  lastModified: "2026-01-03T00:00:00.000Z",
                },
              ],
            }),
            { status: 200 },
          ),
      ),
    );
    expect(await fetchNvstlyTrades("t1")).toEqual([
      {
        symbol: "AAPL",
        type: "sell",
        time: "2026-01-02T00:00:00.000Z",
        price: 190.12,
        previousPrice: 180.5,
        gain: 5,
      },
      {
        symbol: "TSLA",
        type: "short",
        time: "2026-01-03T00:00:00.000Z",
        price: 250,
        previousPrice: 260,
      },
    ]);
  });
});

describe("syncNvstlyLeaders", () => {
  it("upserts rankings and caps the sync size", async () => {
    const many = Array.from({ length: MAX_NVSTLY_SYNC + 20 }, (_, i) =>
      rankRow(String(i + 1), { rank: i + 1 }),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ data: many, err: false }), { status: 200 })),
    );
    const result = await syncNvstlyLeaders({ limit: 10_000 });
    expect(result).toEqual({ traders: MAX_NVSTLY_SYNC, fetched: MAX_NVSTLY_SYNC });
    expect(inserts).toHaveLength(MAX_NVSTLY_SYNC);
    expect(inserts[0].set).not.toHaveProperty("id");
  });

  it("returns zero for an empty board", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ data: [], err: false }), { status: 200 })),
    );
    expect(await syncNvstlyLeaders()).toEqual({ traders: 0, fetched: 0 });
    expect(inserts).toHaveLength(0);
  });
});

describe("saveNvstlyLeaders", () => {
  it("writes ranking rows", async () => {
    expect(await saveNvstlyLeaders([rankRow("a"), rankRow("b")])).toBe(2);
    expect(inserts.map((i) => i.values.id)).toEqual(["a", "b"]);
  });
});
