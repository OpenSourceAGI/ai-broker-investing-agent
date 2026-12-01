import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const db = vi.hoisted(() => ({
  getConfig: vi.fn(),
  getPriceWindowsBatch: vi.fn(),
  getMarketsInCooldown: vi.fn(),
}));
const sync = vi.hoisted(() => ({ getCachedMarkets: vi.fn(), getMarketById: vi.fn() }));
const gamma = vi.hoisted(() => ({ isMarketBlocked: vi.fn() }));

vi.mock("../src/db/client", () => db);
vi.mock("../src/prediction/sync", () => sync);
vi.mock("../src/prediction/api/gamma", () => gamma);
vi.mock("../src/utils/logger", () => ({
  createChildLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

import {
  detectMovements,
  checkMarket,
  formatTriggerType,
} from "../src/prediction/analysis/detector";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2024-06-01T00:00:00Z");

const market = (over: Record<string, unknown> = {}) => ({
  id: "m1",
  conditionId: "c1",
  question: "Will it rain?",
  slug: "rain",
  eventSlug: "rain",
  category: "weather",
  endDate: new Date(NOW.getTime() + 30 * DAY),
  active: true,
  volumeNum: 100_000,
  tokenYes: "yes1",
  tokenNo: "no1",
  ...over,
});

const config = (over: Record<string, unknown> = {}) => ({
  alertsPaused: false,
  minVolumeUsd: 10_000,
  minDaysToResolution: 3,
  cooldownMinutes: 60,
  blocklistCategories: [],
  blocklistKeywords: [],
  triggers: [{ minutes: 10, cents: 5 }],
  ...over,
});

const win = (oldest: number | null, latest: number | null) => ({ oldest, latest, oldestTime: null });
const windows = (entries: Record<string, ReturnType<typeof win>>) => new Map(Object.entries(entries));

beforeEach(() => {
  vi.useFakeTimers().setSystemTime(NOW);
  vi.clearAllMocks();
  db.getConfig.mockResolvedValue(config());
  db.getMarketsInCooldown.mockResolvedValue(new Set());
  db.getPriceWindowsBatch.mockResolvedValue(new Map());
  sync.getCachedMarkets.mockReturnValue([market()]);
  gamma.isMarketBlocked.mockReturnValue({ blocked: false });
});

afterEach(() => vi.useRealTimers());

describe("detectMovements", () => {
  it("does nothing while alerts are paused", async () => {
    db.getConfig.mockResolvedValue(config({ alertsPaused: true }));
    expect(await detectMovements()).toEqual([]);
    expect(sync.getCachedMarkets).not.toHaveBeenCalled();
  });

  it("flags a YES move at or above the cents threshold with the move expressed in cents", async () => {
    db.getPriceWindowsBatch.mockResolvedValue(windows({ yes1: win(0.4, 0.46) }));
    const [movement] = await detectMovements();
    expect(movement).toMatchObject({
      marketId: "m1",
      tokenId: "yes1",
      side: "YES",
      priceBefore: 0.4,
      priceAfter: 0.46,
      timeWindowMinutes: 10,
    });
    expect(movement.changePercent).toBeCloseTo(6);
    expect(movement.detectedAt).toEqual(NOW);
  });

  it("flags downward moves as negative and treats exactly the threshold as a hit", async () => {
    db.getConfig.mockResolvedValue(config({ triggers: [{ minutes: 10, cents: 25 }] }));
    db.getPriceWindowsBatch.mockResolvedValue(windows({ yes1: win(0.75, 0.5) }));
    const [movement] = await detectMovements();
    expect(movement.changePercent).toBe(-25);
  });

  it("ignores moves below the threshold", async () => {
    db.getPriceWindowsBatch.mockResolvedValue(windows({ yes1: win(0.4, 0.44), no1: win(0.6, 0.56) }));
    expect(await detectMovements()).toEqual([]);
  });

  it("checks the NO token when YES did not move", async () => {
    db.getPriceWindowsBatch.mockResolvedValue(windows({ yes1: win(0.5, 0.5), no1: win(0.5, 0.4) }));
    const [movement] = await detectMovements();
    expect(movement).toMatchObject({ side: "NO", tokenId: "no1" });
  });

  it("reports one alert per market even when both sides and several triggers fire", async () => {
    db.getConfig.mockResolvedValue(config({ triggers: [{ minutes: 10, cents: 5 }, { minutes: 60, cents: 5 }] }));
    db.getPriceWindowsBatch.mockResolvedValue(windows({ yes1: win(0.4, 0.5), no1: win(0.6, 0.5) }));
    const out = await detectMovements();
    expect(out).toHaveLength(1);
    expect(out[0].side).toBe("YES");
    expect(out[0].timeWindowMinutes).toBe(10);
  });

  it("falls through to a later trigger when the first window is quiet", async () => {
    db.getConfig.mockResolvedValue(config({ triggers: [{ minutes: 10, cents: 5 }, { minutes: 60, cents: 5 }] }));
    db.getPriceWindowsBatch.mockImplementation(async (_ids: string[], minutes: number) =>
      minutes === 60 ? windows({ yes1: win(0.3, 0.5) }) : new Map(),
    );
    const out = await detectMovements();
    expect(out).toHaveLength(1);
    expect(out[0].timeWindowMinutes).toBe(60);
  });

  it("skips windows with missing data", async () => {
    db.getPriceWindowsBatch.mockResolvedValue(windows({ yes1: win(null, 0.9), no1: win(0.1, null) }));
    expect(await detectMovements()).toEqual([]);
  });

  it("filters out low-volume, near-resolution and blocklisted markets before querying prices", async () => {
    sync.getCachedMarkets.mockReturnValue([
      market({ id: "low", volumeNum: 9_999 }),
      market({ id: "soon", endDate: new Date(NOW.getTime() + 2 * DAY) }),
      market({ id: "blocked", question: "Bad topic" }),
    ]);
    gamma.isMarketBlocked.mockImplementation((q: string) => ({ blocked: q === "Bad topic" }));
    expect(await detectMovements()).toEqual([]);
    expect(db.getMarketsInCooldown).not.toHaveBeenCalled();
    expect(db.getPriceWindowsBatch).not.toHaveBeenCalled();
  });

  it("keeps markets without an end date and exactly at the volume and day limits", async () => {
    sync.getCachedMarkets.mockReturnValue([
      market({ id: "open-ended", endDate: null, tokenYes: "a", tokenNo: "" }),
      market({ id: "edge", volumeNum: 10_000, endDate: new Date(NOW.getTime() + 3 * DAY), tokenYes: "b", tokenNo: "" }),
    ]);
    db.getPriceWindowsBatch.mockResolvedValue(windows({ a: win(0.1, 0.3), b: win(0.1, 0.3) }));
    const out = await detectMovements();
    expect(out.map((m) => m.marketId).sort()).toEqual(["edge", "open-ended"]);
  });

  it("passes the blocklist config to the blocker", async () => {
    db.getConfig.mockResolvedValue(config({ blocklistCategories: ["crypto"], blocklistKeywords: ["nsfw"] }));
    await detectMovements();
    expect(gamma.isMarketBlocked).toHaveBeenCalledWith("Will it rain?", "weather", ["crypto"], ["nsfw"]);
  });

  it("skips markets in cooldown and stops when all of them are", async () => {
    db.getMarketsInCooldown.mockResolvedValue(new Set(["m1"]));
    expect(await detectMovements()).toEqual([]);
    expect(db.getMarketsInCooldown).toHaveBeenCalledWith(["m1"], 60);
    expect(db.getPriceWindowsBatch).not.toHaveBeenCalled();
  });

  it("only queries tokens that exist", async () => {
    sync.getCachedMarkets.mockReturnValue([market({ tokenNo: "" })]);
    await detectMovements();
    expect(db.getPriceWindowsBatch).toHaveBeenCalledWith(["yes1"], 10);
  });

  it("returns nothing for an empty cache", async () => {
    sync.getCachedMarkets.mockReturnValue([]);
    expect(await detectMovements()).toEqual([]);
  });
});

describe("checkMarket", () => {
  it("returns nothing when the market is not cached", async () => {
    sync.getMarketById.mockReturnValue(undefined);
    expect(await checkMarket("nope")).toEqual([]);
    expect(db.getConfig).not.toHaveBeenCalled();
  });

  it("ignores filters and cooldown (manual test) and reports the first trigger that fires", async () => {
    sync.getMarketById.mockReturnValue(market({ volumeNum: 1 }));
    db.getConfig.mockResolvedValue(config({ triggers: [{ minutes: 10, cents: 5 }, { minutes: 60, cents: 5 }] }));
    db.getPriceWindowsBatch.mockResolvedValue(windows({ yes1: win(0.4, 0.5) }));
    const out = await checkMarket("m1");
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ side: "YES", timeWindowMinutes: 10 });
    expect(db.getPriceWindowsBatch).toHaveBeenCalledTimes(1);
    expect(db.getMarketsInCooldown).not.toHaveBeenCalled();
  });

  it("falls back to the NO side and to later triggers", async () => {
    sync.getMarketById.mockReturnValue(market());
    db.getConfig.mockResolvedValue(config({ triggers: [{ minutes: 10, cents: 5 }, { minutes: 60, cents: 5 }] }));
    db.getPriceWindowsBatch.mockImplementation(async (_ids: string[], minutes: number) =>
      minutes === 60 ? windows({ no1: win(0.5, 0.35) }) : new Map(),
    );
    const out = await checkMarket("m1");
    expect(out[0]).toMatchObject({ side: "NO", timeWindowMinutes: 60 });
  });

  it("returns an empty list when nothing moved or a token is absent", async () => {
    sync.getMarketById.mockReturnValue(market({ tokenYes: "" }));
    db.getPriceWindowsBatch.mockResolvedValue(windows({ no1: win(0.5, 0.51) }));
    expect(await checkMarket("m1")).toEqual([]);
    expect(db.getPriceWindowsBatch).toHaveBeenCalledWith(["no1"], 10);
  });
});

describe("formatTriggerType", () => {
  it("encodes direction and window", () => {
    expect(formatTriggerType(5, 10)).toBe("UP_10m");
    expect(formatTriggerType(-0.1, 60)).toBe("DOWN_60m");
    expect(formatTriggerType(0, 5)).toBe("UP_5m");
  });
});
