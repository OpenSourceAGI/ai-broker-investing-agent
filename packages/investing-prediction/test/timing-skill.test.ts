import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMING_SKILL_DRAWS,
  DEFAULT_TIMING_SKILL_SEED,
  computeForecasterTrustScore,
  computeTimingSkill,
  type HeldInterval,
} from 'investing-prediction';

/** Deterministic LCG in [0, 1). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

/** Closes of a random walk with `drift` and roughly `vol` daily log returns. */
function walk(count: number, drift: number, vol: number, seed: number): number[] {
  const r = rng(seed);
  const closes = [100];
  for (let i = 1; i < count; i++) {
    closes.push(closes[i - 1] * Math.exp(drift + (r() + r() + r() - 1.5) * 2 * vol));
  }
  return closes;
}

/** Trades that ignore prices: a random gap, then a fixed hold, until the bars run out. */
function randomTrades(count: number, hold: number, seed: number, from = 0): HeldInterval[] {
  const r = rng(seed);
  const trades: HeldInterval[] = [];
  let cursor = from;
  for (;;) {
    const entryIndex = cursor + Math.floor(r() * 12);
    const exitIndex = entryIndex + hold;
    if (exitIndex >= count) return trades;
    trades.push({ entryIndex, exitIndex });
    cursor = exitIndex + 1;
  }
}

/** Per-trade simple returns, the R-multiples the backtest route hands to trust. */
const tradeReturns = (closes: number[], trades: HeldInterval[]) =>
  trades.map(({ entryIndex, exitIndex }) => closes[exitIndex] / closes[entryIndex] - 1);

describe("computeTimingSkill edge cases", () => {
  it("has nothing to judge without trades", () => {
    const result = computeTimingSkill([100, 101, 102], []);
    expect(result.reason).toBe("no-trades");
    expect(result.score).toBeNull();
    expect(result.pValue).toBeNull();
    expect(result.trades).toBe(0);
  });

  it("gives buy and hold no freedom, because one full-window trade fits only one way", () => {
    const closes = walk(300, 0.001, 0.01, 1);
    const result = computeTimingSkill(closes, [{ entryIndex: 0, exitIndex: 299 }]);
    expect(result.reason).toBe("no-freedom");
    expect(result.score).toBeNull();
    expect(result.nullMeanLogReturn).toBeCloseTo(Math.log(closes[299] / closes[0]), 12);
  });

  it("matches exposure exactly: under constant drift every schedule earns the same", () => {
    // Each bar returns exactly 0.2%, so any schedule holding 30 bars earns 0.06.
    const closes = Array.from({ length: 200 }, (_, i) => 100 * Math.exp(0.002 * i));
    const trades = [
      { entryIndex: 10, exitIndex: 20 },
      { entryIndex: 50, exitIndex: 55 },
      { entryIndex: 120, exitIndex: 135 },
    ];
    const result = computeTimingSkill(closes, trades);
    expect(result.heldBars).toBe(30);
    expect(result.reason).toBe("no-freedom");
    expect(result.nullMeanLogReturn).toBeCloseTo(0.06, 10);
    expect(result.strategyLogReturn).toBeCloseTo(0.06, 10);
  });

  it("accepts a zero-length trade, such as a buy on the last bar", () => {
    const closes = walk(50, 0, 0.01, 2);
    const result = computeTimingSkill(closes, [
      { entryIndex: 5, exitIndex: 10 },
      { entryIndex: 49, exitIndex: 49 },
    ]);
    expect(result.reason).toBe("ok");
    expect(result.heldBars).toBe(5);
  });

  it("pins the defaults and replays exactly for a seed", () => {
    const closes = walk(400, 0.0005, 0.012, 3);
    const trades = randomTrades(400, 8, 4);
    const a = computeTimingSkill(closes, trades);
    const b = computeTimingSkill(closes, trades);
    const other = computeTimingSkill(closes, trades, { seed: 99 });

    expect(DEFAULT_TIMING_SKILL_DRAWS).toBe(1000);
    expect(DEFAULT_TIMING_SKILL_SEED).toBe(1);
    expect(a.draws).toBe(1000);
    expect(a.seed).toBe(1);
    expect(b).toEqual(a);
    expect(other.nullMeanLogReturn).not.toBe(a.nullMeanLogReturn);
    expect(other.score).toBeCloseTo(a.score as number, 0);
  });

  it("reports edge, score and p-value that agree with each other", () => {
    const closes = walk(400, 0.0005, 0.012, 5);
    const result = computeTimingSkill(closes, randomTrades(400, 8, 6));
    const { strategyLogReturn, nullMeanLogReturn, score, pValue, edgePercent } = result;

    expect(edgePercent).toBeCloseTo((Math.exp(strategyLogReturn - (nullMeanLogReturn as number)) - 1) * 100, 10);
    expect(Math.sign(edgePercent as number)).toBe(Math.sign(score as number));
    expect(pValue).toBeGreaterThan(0);
    expect(pValue).toBeLessThanOrEqual(1);
  });
});

describe("computeTimingSkill separates timing from drift", () => {
  // A strong uptrend: +0.2% a day with 1% daily noise, 700 bars.
  const closes = walk(700, 0.002, 0.01, 7);

  it("gives random entries a high trust score but no timing skill", () => {
    const scores: number[] = [];
    const trusts: number[] = [];
    let significant = 0;
    for (let s = 1; s <= 40; s++) {
      const trades = randomTrades(700, 10, 1000 + s);
      const timing = computeTimingSkill(closes, trades, { draws: 400, seed: s });
      scores.push(timing.score as number);
      if ((timing.pValue as number) <= 0.05) significant++;
      trusts.push(computeForecasterTrustScore(tradeReturns(closes, trades)).score as number);
    }
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

    // Drift alone makes trust look like skill...
    expect(mean(trusts)).toBeGreaterThan(2);
    expect(trusts.filter((t) => t > 2).length).toBeGreaterThan(30);
    // ...while timing skill stays centred on zero, with about 5% false alarms.
    expect(Math.abs(mean(scores))).toBeLessThan(0.4);
    expect(significant).toBeLessThanOrEqual(6);
  });

  it("scores perfect foresight far above the null and the worst timing far below", () => {
    const hold = 10;
    // Greedy pick of the best and worst non-overlapping 10-bar windows.
    const pick = (better: (a: number, b: number) => boolean) => {
      const taken = new Array<boolean>(700).fill(false);
      const starts = Array.from({ length: 700 - hold }, (_, i) => i).sort((a, b) => {
        const ra = closes[a + hold] / closes[a];
        const rb = closes[b + hold] / closes[b];
        return better(ra, rb) ? -1 : better(rb, ra) ? 1 : 0;
      });
      const trades: HeldInterval[] = [];
      for (const start of starts) {
        if (trades.length === 20) break;
        if (taken.slice(start, start + hold + 1).some(Boolean)) continue;
        taken.fill(true, start, start + hold + 1);
        trades.push({ entryIndex: start, exitIndex: start + hold });
      }
      return trades.sort((a, b) => a.entryIndex - b.entryIndex);
    };

    const best = computeTimingSkill(closes, pick((a, b) => a > b), { windowStart: 0 });
    const worst = computeTimingSkill(closes, pick((a, b) => a < b), { windowStart: 0 });
    expect(best.score).toBeGreaterThan(3);
    expect(best.pValue).toBeCloseTo(1 / 1001, 10);
    expect(worst.score).toBeLessThan(-3);
    expect(worst.pValue).toBe(1);
  });

  it("keeps the null out of bars before the first entry by default", () => {
    // 200 bars of a steep decline, then a flat random walk. The strategy only
    // trades the flat part, as if it had a 200-bar warmup.
    const crash = walk(200, -0.01, 0.01, 8);
    const flat = walk(500, 0, 0.01, 9).map((c) => (c * crash[199]) / 100);
    const path = [...crash, ...flat.slice(1)];
    const trades = randomTrades(path.length, 10, 10, 210);

    const fromEntry = computeTimingSkill(path, trades);
    const fromStart = computeTimingSkill(path, trades, { windowStart: 0 });
    expect(fromEntry.windowBars).toBe(path.length - trades[0].entryIndex);
    expect(Math.abs(fromEntry.score as number)).toBeLessThan(3);
    // Let the null trade the decline and sitting it out looks like skill.
    expect(fromStart.score as number).toBeGreaterThan(3);
    expect(fromStart.score as number).toBeGreaterThan((fromEntry.score as number) + 4);
  });
});

describe("computeTimingSkill input checks", () => {
  const closes = [100, 101, 99, 102, 103, 101];

  it("rejects bad closes", () => {
    expect(() => computeTimingSkill("x" as never, [])).toThrow(TypeError);
    expect(() => computeTimingSkill([100, Number.NaN], [])).toThrow("closes[1] must be a finite number");
    expect(() => computeTimingSkill([100, 0], [])).toThrow("closes[1] must be positive");
  });

  it("rejects trades that are out of range, reversed or overlapping", () => {
    expect(() => computeTimingSkill(closes, [{ entryIndex: 2, exitIndex: 6 }])).toThrow(
      "trades[0] indices must be integers within closes",
    );
    expect(() => computeTimingSkill(closes, [{ entryIndex: 3, exitIndex: 2 }])).toThrow(
      "trades[0] exits before it enters",
    );
    expect(() =>
      computeTimingSkill(closes, [
        { entryIndex: 0, exitIndex: 2 },
        { entryIndex: 2, exitIndex: 4 },
      ]),
    ).toThrow("trades[1] overlaps the trade before it");
  });

  it("rejects bad options", () => {
    const trades = [{ entryIndex: 1, exitIndex: 3 }];
    expect(() => computeTimingSkill(closes, trades, { draws: 1 })).toThrow("draws must be an integer from 2 to 100000");
    expect(() => computeTimingSkill(closes, trades, { seed: -1 })).toThrow("seed must be a uint32");
    expect(() => computeTimingSkill(closes, trades, { windowStart: 2 })).toThrow(
      "windowStart must be an integer from 0 to the first entry",
    );
  });
});
