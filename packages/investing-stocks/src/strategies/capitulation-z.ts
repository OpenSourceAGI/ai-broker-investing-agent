/**
 * Capitulation Z: a volatility-scaled 3-day selloff indicator and a long-only
 * dip-buy strategy built on it.
 *
 * Indicator. For bar t, with daily log returns r_j = ln(C_j / C_{j-1}):
 *
 *     move_t  = ln(C_t / C_{t-horizon})                          // the last 3 days
 *     sigma_t = sample std of r_j for the `volWindow` returns
 *               that end just before the move (j = t-horizon-volWindow+1 .. t-horizon)
 *     z_t     = move_t / (sigma_t * sqrt(horizon))
 *
 * `z_t` is how many standard deviations the last three days fell, measured
 * against the volatility the stock showed before the selloff began. The move
 * itself never enters its own volatility estimate, so a crash does not inflate
 * sigma and hide itself.
 *
 * Strategy (signals at the bar's close, one position at a time):
 *   - BUY  when flat, z crosses below `entryZ` (-2.0) on this bar, and the
 *          close is above its `trendPeriod` (200) bar simple moving average.
 *   - SELL when long and z has recovered to `exitZ` (+0.5) or above, or the
 *          position has been held `maxHoldBars` (8) bars.
 *
 * Where the numbers come from. They were fixed before any evaluation and are
 * not fitted to the data this repository ships:
 *   - 3-day horizon, the 200-bar trend filter and the 8-bar time stop come from
 *     the one daily-bar dip-buy design that survived out of sample in the
 *     author's research log (F4).
 *   - The +0.5 recovery exit comes from a later crypto dip-buy study (I23-i).
 *   - The -2.0 entry and the 20-bar volatility window are textbook conventions.
 * Changing a default needs a test that pins the new number.
 *
 * This is pure and offline. It maps bars to one `TradeSignal` per bar and never
 * sizes, routes or places an order. `timestamp` comes from each bar's own
 * `date`, never the wall clock, so replays are deterministic.
 */

import type { TradeSignal } from 'investing-core';
import type { HistoricalQuote } from "../quote-cache-service";

/** Configuration for {@link evaluateCapitulationZ}. Periods are in bars. */
export interface CapitulationZConfig {
  /** Length of the selloff being measured (default 3). */
  horizon: number;
  /** Daily returns used for the pre-move volatility (default 20). */
  volWindow: number;
  /** Buy when z crosses below this (default -2.0). */
  entryZ: number;
  /** Sell once z is back at or above this (default +0.5). */
  exitZ: number;
  /** Simple moving average the close must be above to buy (default 200). */
  trendPeriod: number;
  /** Sell after holding this many bars (default 8). */
  maxHoldBars: number;
}

export const DEFAULT_CAPITULATION_Z_CONFIG: CapitulationZConfig = {
  horizon: 3,
  volWindow: 20,
  entryZ: -2.0,
  exitZ: 0.5,
  trendPeriod: 200,
  maxHoldBars: 8,
};

/** Volatility at or below this counts as zero, so z is undefined. */
const MIN_SIGMA = 1e-10;

/** The bar fields the indicator reads. `HistoricalQuote` satisfies it. */
export type CapitulationZBar = Pick<HistoricalQuote, "date" | "close">;

export interface CapitulationZPoint {
  date: string;
  /** z for this bar, or null while its windows fill or when sigma is about zero. */
  z: number | null;
  /** `trendPeriod`-bar simple moving average of close, or null while it fills. */
  trendSma: number | null;
}

/** Fills defaults and throws on any value the rules cannot use. */
export function normalizeCapitulationZConfig(
  config: Partial<CapitulationZConfig> = {},
): CapitulationZConfig {
  const cfg = { ...DEFAULT_CAPITULATION_Z_CONFIG, ...config };
  for (const name of ["horizon", "trendPeriod", "maxHoldBars"] as const) {
    if (!Number.isInteger(cfg[name]) || cfg[name] < 1) {
      throw new Error(`${name} must be a positive integer`);
    }
  }
  if (!Number.isInteger(cfg.volWindow) || cfg.volWindow < 2) {
    throw new Error("volWindow must be an integer of at least 2");
  }
  if (!Number.isFinite(cfg.entryZ) || !Number.isFinite(cfg.exitZ)) {
    throw new Error("entryZ and exitZ must be finite numbers");
  }
  if (cfg.entryZ >= cfg.exitZ) {
    throw new Error("entryZ must be below exitZ");
  }
  return cfg;
}

/**
 * Bars are untrusted input. A NaN close would silently suppress every signal
 * and a non-positive one has no logarithm, so both fail loudly with the index.
 */
function validateBars(bars: readonly CapitulationZBar[]): void {
  if (!Array.isArray(bars)) {
    throw new Error("bars must be an array");
  }
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    if (!bar || typeof bar.close !== "number" || !Number.isFinite(bar.close) || bar.close <= 0) {
      throw new Error(`bars[${i}].close must be a positive finite number`);
    }
    if (typeof bar.date !== "string" || !bar.date.trim() || Number.isNaN(Date.parse(bar.date))) {
      throw new Error(`bars[${i}].date must be a valid date string`);
    }
  }
}

/**
 * Computes z and the trend average for every bar. Each point reads only its
 * own bar and earlier ones, so appending bars never changes an earlier point.
 */
export function computeCapitulationZSeries(
  bars: readonly CapitulationZBar[],
  config: Partial<CapitulationZConfig> = {},
): CapitulationZPoint[] {
  const { horizon, volWindow, trendPeriod } = normalizeCapitulationZConfig(config);
  validateBars(bars);

  const logClose = bars.map((bar) => Math.log(bar.close));
  const points: CapitulationZPoint[] = [];
  let trendSum = 0;

  for (let t = 0; t < bars.length; t++) {
    trendSum += bars[t].close;
    if (t >= trendPeriod) trendSum -= bars[t - trendPeriod].close;
    const trendSma = t >= trendPeriod - 1 ? trendSum / trendPeriod : null;

    let z: number | null = null;
    if (t >= horizon + volWindow) {
      const last = t - horizon;
      const first = last - volWindow + 1;
      let mean = 0;
      for (let j = first; j <= last; j++) mean += logClose[j] - logClose[j - 1];
      mean /= volWindow;
      let squares = 0;
      for (let j = first; j <= last; j++) {
        squares += (logClose[j] - logClose[j - 1] - mean) ** 2;
      }
      const sigma = Math.sqrt(squares / (volWindow - 1));
      // Real daily volatility is around 1e-2. Below this floor the spread is
      // float rounding, and dividing by it would turn a quiet stock into z = -1e14.
      if (sigma > MIN_SIGMA) {
        z = (logClose[t] - logClose[t - horizon]) / (sigma * Math.sqrt(horizon));
      }
    }

    points.push({ date: bars[t].date, z, trendSma });
  }

  return points;
}

/**
 * Replays bars through the Capitulation Z rules and returns one signal per bar,
 * in the same order. Bars before both windows are full are HOLD, so with fewer
 * than `trendPeriod` bars every signal is HOLD. `confidence` is 1 for BUY or
 * SELL and 0 for HOLD.
 *
 * @throws if `config` is invalid, or a bar has a non-positive or non-finite
 *   close or an unparseable date.
 */
export function evaluateCapitulationZ(
  bars: readonly CapitulationZBar[],
  config: Partial<CapitulationZConfig> = {},
): TradeSignal[] {
  const cfg = normalizeCapitulationZConfig(config);
  const series = computeCapitulationZSeries(bars, cfg);
  // The first bar with a trend average and a z for both this bar and the last.
  const firstActionable = Math.max(cfg.trendPeriod - 1, cfg.horizon + cfg.volWindow + 1);

  const signals: TradeSignal[] = [];
  let entryIndex = -1;

  for (let i = 0; i < bars.length; i++) {
    const timestamp = new Date(bars[i].date);
    const { z, trendSma } = series[i];
    const prevZ = i > 0 ? series[i - 1].z : null;
    let action: TradeSignal["action"] = "HOLD";
    let reasoning: string;

    if (i < firstActionable) {
      reasoning = `Warm-up: ${i + 1} of ${firstActionable + 1} bars observed`;
    } else if (entryIndex < 0) {
      const crossedBelow = prevZ !== null && z !== null && prevZ >= cfg.entryZ && z < cfg.entryZ;
      const aboveTrend = trendSma !== null && bars[i].close > trendSma;
      if (crossedBelow && aboveTrend) {
        action = "BUY";
        entryIndex = i;
        reasoning = `${cfg.horizon}-day selloff z ${z.toFixed(2)} crossed below ${cfg.entryZ} with close above SMA${cfg.trendPeriod}`;
      } else if (crossedBelow) {
        reasoning = `Selloff z ${z.toFixed(2)} below ${cfg.entryZ}, but close is under SMA${cfg.trendPeriod}`;
      } else {
        reasoning = z === null ? "Flat; z undefined (zero volatility)" : `Flat; z ${z.toFixed(2)}`;
      }
    } else {
      const held = i - entryIndex;
      if (z !== null && z >= cfg.exitZ) {
        action = "SELL";
        reasoning = `Recovered: z ${z.toFixed(2)} at or above ${cfg.exitZ} after ${held} bars`;
      } else if (held >= cfg.maxHoldBars) {
        action = "SELL";
        reasoning = `Time stop: held ${held} bars`;
      } else {
        reasoning = `Holding long, bar ${held} of ${cfg.maxHoldBars}`;
      }
      if (action === "SELL") entryIndex = -1;
    }

    signals.push({ action, confidence: action === "HOLD" ? 0 : 1, reasoning, timestamp });
  }

  return signals;
}
