import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const getPriceHistory = vi.hoisted(() => vi.fn());
vi.mock("../src/prediction/db/prices", () => ({ getPriceHistory }));

import { calculatePriceChanges } from "../src/prediction/analysis/price-changes";

const NOW_S = 1_700_000_000;
const DAY = 86_400;

beforeEach(() => {
  vi.useFakeTimers().setSystemTime(NOW_S * 1000);
  getPriceHistory.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("calculatePriceChanges", () => {
  it("returns nulls when there is no history", async () => {
    getPriceHistory.mockResolvedValue([]);
    expect(await calculatePriceChanges("t", 0.5)).toEqual({ daily: null, weekly: null, monthly: null });
    getPriceHistory.mockResolvedValue(undefined);
    expect(await calculatePriceChanges("t", 0.5)).toEqual({ daily: null, weekly: null, monthly: null });
    expect(getPriceHistory).toHaveBeenCalledWith("t", { interval: "1h" });
  });

  it("measures the move in percentage points from the last price at or before each horizon", async () => {
    getPriceHistory.mockResolvedValue([
      { timestamp: NOW_S - 31 * DAY, price: 0.2 },
      { timestamp: NOW_S - 8 * DAY, price: 0.3 },
      { timestamp: NOW_S - 2 * DAY, price: 0.4 },
      { timestamp: NOW_S - DAY - 5, price: 0.45 },
      { timestamp: NOW_S - 60, price: 0.55 },
    ]);
    const out = await calculatePriceChanges("t", 0.5);
    expect(out.daily).toBeCloseTo(5);
    expect(out.weekly).toBeCloseTo(20);
    expect(out.monthly).toBeCloseTo(30);
  });

  it("uses a point exactly on the horizon boundary", async () => {
    getPriceHistory.mockResolvedValue([{ timestamp: NOW_S - DAY, price: 0.25 }]);
    const out = await calculatePriceChanges("t", 0.5);
    expect(out.daily).toBeCloseTo(25);
    expect(out.weekly).toBeNull();
  });

  it("reports null for horizons older than all history", async () => {
    getPriceHistory.mockResolvedValue([{ timestamp: NOW_S - 3 * DAY, price: 0.4 }]);
    const out = await calculatePriceChanges("t", 0.5);
    expect(out.daily).toBeCloseTo(10);
    expect(out.weekly).toBeNull();
    expect(out.monthly).toBeNull();
  });

  it("does not depend on the order history is returned in", async () => {
    getPriceHistory.mockResolvedValue([
      { timestamp: NOW_S - 2 * DAY, price: 0.4 },
      { timestamp: NOW_S - 40 * DAY, price: 0.1 },
      { timestamp: NOW_S - 10 * DAY, price: 0.3 },
    ]);
    const out = await calculatePriceChanges("t", 0.5);
    expect(out.daily).toBeCloseTo(10);
    expect(out.weekly).toBeCloseTo(20);
    expect(out.monthly).toBeCloseTo(40);
  });

  it("swallows storage errors and returns nulls", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    getPriceHistory.mockRejectedValue(new Error("db down"));
    expect(await calculatePriceChanges("t", 0.5)).toEqual({ daily: null, weekly: null, monthly: null });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
