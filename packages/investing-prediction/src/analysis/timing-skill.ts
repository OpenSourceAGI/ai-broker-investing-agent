/**
 * Timing Skill.
 *
 * The Forecaster Trust Score (`./trust-score.ts`) is the per-trade Sharpe ratio
 * times sqrt(N). Applied to a long-only stock strategy, it counts the stock's
 * own drift as edge: on a rising stock, buying on random days and holding for a
 * week still averages a positive return, and the score grows with every extra
 * trade. It cannot say whether the strategy knew when to be in the market.
 *
 * Timing Skill asks that question. It is the "timing skill" leg of the paper's
 * Forecast Skill Decomposition (§6.1, future work). It compares the strategy's
 * trades with a null of random schedules that keep everything except timing:
 *   - the same number of trades and the same hold length for each one, so the
 *     same exposure to drift and the same number of round trips, and
 *   - start bars drawn uniformly over every non-overlapping arrangement that
 *     fits the window, from a seeded PRNG so a result replays exactly.
 *
 * The statistic S is the sum of each trade's close-to-close log return from its
 * entry bar to its exit bar. Costs are left out because they cancel: the null
 * makes the same number of round trips, so it pays the same costs.
 *
 *     score  = (S - mean(null)) / std(null)        z-score against the null
 *     pValue = (1 + #{null >= S}) / (1 + draws)    one-sided Monte Carlo p-value
 *     edge   = exp(S - mean(null)) - 1             in percent
 *
 * Window. Random schedules start no earlier than the strategy's first entry.
 * Bars before it hold indicator warmup the strategy could not trade, and a null
 * free to trade a decline the strategy sat out during warmup would hand it
 * credit it did not earn. The cost of that choice is that waiting out a decline
 * before the first trade earns no credit either, so the score errs low.
 *
 * Pure and deterministic: no I/O, no clock, no `Math.random`.
 */

/** One filled trade, as bar indices. Entry and exit both fill at that bar's close. */
export interface HeldInterval {
  entryIndex: number;
  exitIndex: number;
}

export type TimingSkillReason =
  /** Score computed. */
  | "ok"
  /** No trades, so there is no timing to judge. */
  | "no-trades"
  /**
   * Every random schedule earned the same as the strategy, so the null has no
   * spread. Buy and hold lands here: one trade that fills the whole window has
   * nowhere else to go.
   */
  | "no-freedom";

export interface TimingSkillOptions {
  /** Random schedules to draw. Default 1000. */
  draws?: number;
  /** PRNG seed (uint32). Default 1. */
  seed?: number;
  /** First bar a random schedule may use. Default: the first trade's entry. */
  windowStart?: number;
}

export interface TimingSkill {
  /** z-score of S against the null, or null when the reason is not "ok". */
  score: number | null;
  /** Share of random schedules (with the +1 correction) that matched or beat S. */
  pValue: number | null;
  /** How much more the trades compounded than the null's mean, in percent. */
  edgePercent: number | null;
  /** S, the summed log return of the strategy's trades before costs. */
  strategyLogReturn: number;
  nullMeanLogReturn: number | null;
  nullStdLogReturn: number | null;
  trades: number;
  /** Bars the strategy was exposed for, summed over trades. */
  heldBars: number;
  /** Bars random schedules could use. */
  windowBars: number;
  draws: number;
  seed: number;
  reason: TimingSkillReason;
}

export const DEFAULT_TIMING_SKILL_DRAWS = 1000;
export const DEFAULT_TIMING_SKILL_SEED = 1;

/** Mulberry32: a small, fast, well-mixed 32-bit PRNG returning [0, 1). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isIndex(value: unknown, length: number): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < length;
}

/**
 * Scores how much better a strategy's entry timing was than random entries with
 * the same hold lengths.
 *
 * @param closes Close of every bar, oldest first. Must be positive and finite.
 * @param trades The strategy's filled trades in order, non-overlapping: each
 *   entry comes after the previous exit, and `exitIndex >= entryIndex`.
 * @throws {TypeError} If an input is not an array or a close is not finite.
 * @throws {RangeError} For a non-positive close, an out-of-range or overlapping
 *   trade, or an invalid option.
 */
export function computeTimingSkill(
  closes: readonly number[],
  trades: readonly HeldInterval[],
  options: TimingSkillOptions = {},
): TimingSkill {
  if (!Array.isArray(closes)) throw new TypeError("closes must be an array of numbers");
  if (!Array.isArray(trades)) throw new TypeError("trades must be an array");
  const draws = options.draws ?? DEFAULT_TIMING_SKILL_DRAWS;
  const seed = options.seed ?? DEFAULT_TIMING_SKILL_SEED;
  if (!Number.isInteger(draws) || draws < 2 || draws > 100_000)
    throw new RangeError("draws must be an integer from 2 to 100000");
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new RangeError("seed must be a uint32");

  const n = closes.length;
  const logClose = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const c = closes[i];
    if (typeof c !== "number" || !Number.isFinite(c))
      throw new TypeError(`closes[${i}] must be a finite number`);
    if (c <= 0) throw new RangeError(`closes[${i}] must be positive`);
    logClose[i] = Math.log(c);
  }

  let strategyLogReturn = 0;
  let heldBars = 0;
  const lengths: number[] = [];
  let previousExit = -1;
  trades.forEach((trade, i) => {
    if (!isIndex(trade?.entryIndex, n) || !isIndex(trade?.exitIndex, n))
      throw new RangeError(`trades[${i}] indices must be integers within closes`);
    if (trade.exitIndex < trade.entryIndex)
      throw new RangeError(`trades[${i}] exits before it enters`);
    if (trade.entryIndex <= previousExit)
      throw new RangeError(`trades[${i}] overlaps the trade before it`);
    previousExit = trade.exitIndex;
    lengths.push(trade.exitIndex - trade.entryIndex);
    heldBars += trade.exitIndex - trade.entryIndex;
    strategyLogReturn += logClose[trade.exitIndex] - logClose[trade.entryIndex];
  });

  const k = trades.length;
  const windowStart = options.windowStart ?? (k > 0 ? trades[0].entryIndex : 0);
  if (!Number.isInteger(windowStart) || windowStart < 0 || (k > 0 && windowStart > trades[0].entryIndex))
    throw new RangeError("windowStart must be an integer from 0 to the first entry");
  const windowBars = Math.max(0, n - windowStart);

  const empty = {
    score: null, pValue: null, edgePercent: null,
    nullMeanLogReturn: null, nullStdLogReturn: null,
  };
  const base = { strategyLogReturn, trades: k, heldBars, windowBars, draws, seed };
  if (k === 0) return { ...empty, ...base, reason: "no-trades" };

  // Each trade fills lengths[j] + 1 bars (entry through exit). Placing k trades
  // and `free` idle bars in a row is choosing which k of the k + free slots are
  // trades, then which trade goes in each.
  const free = windowBars - heldBars - k;
  const slots = free + k;
  const rand = mulberry32(seed);
  const order = lengths.slice();
  const taken = new Uint8Array(slots);
  const picks = new Int32Array(k);
  const nullReturns = new Float64Array(draws);
  let sum = 0;

  for (let d = 0; d < draws; d++) {
    for (let j = k - 1; j > 0; j--) {
      const swap = Math.floor(rand() * (j + 1));
      const tmp = order[j]; order[j] = order[swap]; order[swap] = tmp;
    }
    // Floyd's algorithm picks k distinct slots uniformly with k random numbers,
    // so a draw costs O(k log k) after the sort, not O(window).
    for (let j = slots - k, c = 0; j < slots; j++, c++) {
      const t = Math.floor(rand() * (j + 1));
      const slot = taken[t] ? j : t;
      taken[slot] = 1;
      picks[c] = slot;
    }
    picks.sort();
    // The j-th picked slot has j trades and (slot - j) idle bars before it.
    let total = 0;
    let occupied = 0;
    for (let j = 0; j < k; j++) {
      taken[picks[j]] = 0;
      const entry = windowStart + picks[j] - j + occupied;
      total += logClose[entry + order[j]] - logClose[entry];
      occupied += order[j] + 1;
    }
    nullReturns[d] = total;
    sum += total;
  }

  const nullMean = sum / draws;
  let squares = 0;
  let atLeast = 0;
  // Float sums of the same trades in a different order can differ in the last
  // bits, so a tie within this tolerance counts as matching S.
  const tie = 1e-12 * Math.max(1, Math.abs(strategyLogReturn));
  for (let d = 0; d < draws; d++) {
    squares += (nullReturns[d] - nullMean) ** 2;
    if (nullReturns[d] >= strategyLogReturn - tie) atLeast++;
  }
  const nullStd = Math.sqrt(squares / (draws - 1));
  if (!(nullStd > 1e-12)) {
    return {
      ...empty, ...base,
      nullMeanLogReturn: nullMean, nullStdLogReturn: nullStd,
      reason: "no-freedom",
    };
  }

  return {
    score: (strategyLogReturn - nullMean) / nullStd,
    pValue: (1 + atLeast) / (1 + draws),
    edgePercent: (Math.exp(strategyLogReturn - nullMean) - 1) * 100,
    nullMeanLogReturn: nullMean,
    nullStdLogReturn: nullStd,
    ...base,
    reason: "ok",
  };
}
