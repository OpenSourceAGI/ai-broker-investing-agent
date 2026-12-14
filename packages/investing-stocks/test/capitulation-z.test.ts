import { describe, expect, it } from "vitest";
import {
  DEFAULT_CAPITULATION_Z_CONFIG,
  computeCapitulationZSeries,
  evaluateCapitulationZ,
  normalizeCapitulationZConfig,
  type CapitulationZBar,
} from 'investing-stocks';

const day = (i: number) => new Date(Date.UTC(2020, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);

/** Bar 0 closes at `start`; bar i+1 applies log return `returns[i]`. */
function barsFromReturns(returns: readonly number[], start = 100): CapitulationZBar[] {
  const bars: CapitulationZBar[] = [{ date: day(0), close: start }];
  let close = start;
  returns.forEach((r, i) => {
    close *= Math.exp(r);
    bars.push({ date: day(i + 1), close });
  });
  return bars;
}

/** `count` returns of `drift` plus a +/-1% zigzag, so sigma is about 1%. */
const zigzag = (count: number, drift: number) =>
  Array.from({ length: count }, (_, i) => drift + (i % 2 === 0 ? 0.01 : -0.01));

/** Deterministic LCG in [0, 1). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

/** A random walk drifting up, with a 3-day -2.5% selloff every 60 bars. */
function walkWithSelloffs(count: number, seed: number): CapitulationZBar[] {
  const r = rng(seed);
  const returns = Array.from({ length: count }, (_, i) => {
    if (i % 60 >= 57) return -0.025;
    return 0.003 + (r() + r() + r() - 1.5) * 0.02;
  });
  return barsFromReturns(returns);
}

describe("Capitulation Z defaults", () => {
  it("pins every rule number", () => {
    expect(DEFAULT_CAPITULATION_Z_CONFIG).toEqual({
      horizon: 3,
      volWindow: 20,
      entryZ: -2.0,
      exitZ: 0.5,
      trendPeriod: 200,
      maxHoldBars: 8,
    });
  });

  it("rejects configs the rules cannot use", () => {
    expect(() => normalizeCapitulationZConfig({ horizon: 0 })).toThrow("horizon must be a positive integer");
    expect(() => normalizeCapitulationZConfig({ maxHoldBars: 2.5 })).toThrow("maxHoldBars must be a positive integer");
    expect(() => normalizeCapitulationZConfig({ volWindow: 1 })).toThrow("volWindow must be an integer of at least 2");
    expect(() => normalizeCapitulationZConfig({ entryZ: Number.NaN })).toThrow("entryZ and exitZ must be finite numbers");
    expect(() => normalizeCapitulationZConfig({ entryZ: 1 })).toThrow("entryZ must be below exitZ");
  });

  it("rejects bars with no usable close or date", () => {
    const good = { date: day(0), close: 100 };
    expect(() => evaluateCapitulationZ([good, { date: day(1), close: 0 }])).toThrow(
      "bars[1].close must be a positive finite number",
    );
    expect(() => evaluateCapitulationZ([good, { date: day(1), close: Number.NaN }])).toThrow(
      "bars[1].close must be a positive finite number",
    );
    expect(() => evaluateCapitulationZ([{ date: "not a date", close: 100 }])).toThrow(
      "bars[0].date must be a valid date string",
    );
  });
});

describe("computeCapitulationZSeries", () => {
  it("scales the 3-day move by the volatility of the 20 returns before it", () => {
    // 23 zigzag returns of +/-1%, then three -2% days. The 20 returns before
    // the move are ten +1% and ten -1%: mean 0, sample std sqrt(0.002 / 19).
    const bars = barsFromReturns([...zigzag(23, 0), -0.02, -0.02, -0.02]);
    const series = computeCapitulationZSeries(bars);

    expect(series).toHaveLength(27);
    expect(series[22].z).toBeNull(); // needs 23 returns before it
    expect(series[26].z).toBeCloseTo(-0.06 / (Math.sqrt(0.002 / 19) * Math.sqrt(3)), 10);
    expect(series[26].z).toBeCloseTo(-3.3764, 4);
  });

  it("leaves z undefined when the prior returns have no spread", () => {
    const bars = barsFromReturns([...Array(23).fill(0.001), -0.05, -0.05, -0.05]);
    expect(computeCapitulationZSeries(bars)[26].z).toBeNull();
  });

  it("averages exactly trendPeriod closes", () => {
    const bars = Array.from({ length: 6 }, (_, i) => ({ date: day(i), close: i + 1 }));
    const series = computeCapitulationZSeries(bars, { trendPeriod: 4, volWindow: 2, horizon: 1 });
    expect(series.map((p) => p.trendSma)).toEqual([null, null, null, 2.5, 3.5, 4.5]);
  });
});

describe("evaluateCapitulationZ", () => {
  it("returns nothing for no bars and only HOLD before the 200-bar trend fills", () => {
    expect(evaluateCapitulationZ([])).toEqual([]);
    const signals = evaluateCapitulationZ(barsFromReturns(zigzag(198, 0.001)));
    expect(signals).toHaveLength(199);
    expect(signals.every((s) => s.action === "HOLD")).toBe(true);
  });

  it("buys the bar a selloff crosses -2 in an uptrend", () => {
    // Bar 241 is the first -3% day. Its 3-day move still holds two zigzag
    // days, so z is only about -1.6. Bar 242 takes it to about -3.9.
    const bars = barsFromReturns([...zigzag(240, 0.001), -0.03, -0.03, -0.03, ...zigzag(20, 0.001)]);
    const series = computeCapitulationZSeries(bars);
    const signals = evaluateCapitulationZ(bars);

    expect(series[241].z).toBeGreaterThan(-2);
    expect(series[242].z).toBeLessThan(-2);
    expect(bars[242].close).toBeGreaterThan(series[242].trendSma as number);
    expect(signals.findIndex((s) => s.action === "BUY")).toBe(242);
    expect(signals[242].timestamp).toEqual(new Date(bars[242].date));
  });

  it("does not buy the same selloff when the close is under its 200-bar average", () => {
    const bars = barsFromReturns([...zigzag(240, -0.001), -0.03, -0.03, -0.03, ...zigzag(20, -0.001)]);
    const signals = evaluateCapitulationZ(bars);

    expect(computeCapitulationZSeries(bars)[242].z).toBeLessThan(-2);
    expect(signals.some((s) => s.action === "BUY")).toBe(false);
    expect(signals[242].reasoning).toContain("under SMA200");
  });

  it("sells on the first bar z is back at +0.5", () => {
    const bars = barsFromReturns([...zigzag(240, 0.001), -0.03, -0.03, -0.03, 0.03, 0.03, 0.03, ...zigzag(20, 0.001)]);
    const series = computeCapitulationZSeries(bars);
    const signals = evaluateCapitulationZ(bars);
    const sell = signals.findIndex((s) => s.action === "SELL");

    expect(sell).toBe(245);
    expect(series[244].z).toBeLessThan(0.5);
    expect(series[245].z).toBeGreaterThanOrEqual(0.5);
    expect(signals[245].reasoning).toContain("Recovered");
  });

  it("sells after 8 bars when z never recovers", () => {
    const flat = Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? 0.002 : -0.002));
    const bars = barsFromReturns([...zigzag(240, 0.001), -0.03, -0.03, -0.03, ...flat]);
    const signals = evaluateCapitulationZ(bars);

    expect(signals.findIndex((s) => s.action === "BUY")).toBe(242);
    expect(signals.findIndex((s) => s.action === "SELL")).toBe(250);
    expect(signals[250].reasoning).toBe("Time stop: held 8 bars");
    expect(signals.slice(243, 250).every((s) => s.action === "HOLD")).toBe(true);
  });

  it("alternates BUY and SELL and trades the walk with selloffs", () => {
    const actions = evaluateCapitulationZ(walkWithSelloffs(900, 3))
      .map((s) => s.action)
      .filter((a) => a !== "HOLD");
    expect(actions.length).toBeGreaterThanOrEqual(4);
    actions.forEach((a, i) => expect(a).toBe(i % 2 === 0 ? "BUY" : "SELL"));
  });
});

describe("Capitulation Z causality", () => {
  const bars = walkWithSelloffs(900, 11);
  const full = evaluateCapitulationZ(bars);
  const fullSeries = computeCapitulationZSeries(bars);
  const trades = full.flatMap((s, i) => (s.action === "HOLD" ? [] : [i]));
  // Cut right after a BUY, right after a SELL, and between trades.
  const cuts = [trades[0] + 1, trades[1] + 1, Math.floor((trades[2] + trades[3]) / 2), 899];

  it("has trades before the cut points, so the checks below are not vacuous", () => {
    expect(trades.length).toBeGreaterThanOrEqual(4);
    expect(full[trades[0]].action).toBe("BUY");
  });

  it.each(cuts)("gives the same signals on the first %i bars when the rest is missing", (cut) => {
    expect(evaluateCapitulationZ(bars.slice(0, cut))).toEqual(full.slice(0, cut));
    expect(computeCapitulationZSeries(bars.slice(0, cut))).toEqual(fullSeries.slice(0, cut));
  });

  it.each(cuts)("ignores any rewrite of the bars after bar %i", (cut) => {
    const r = rng(cut);
    const rewritten = bars.map((bar, i) => (i < cut ? bar : { ...bar, close: 1 + r() * 500 }));
    expect(evaluateCapitulationZ(rewritten).slice(0, cut)).toEqual(full.slice(0, cut));
    expect(computeCapitulationZSeries(rewritten).slice(0, cut)).toEqual(fullSeries.slice(0, cut));
  });
});
