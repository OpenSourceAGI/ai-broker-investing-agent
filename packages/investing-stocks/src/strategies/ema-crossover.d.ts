/**
 * Long-only EMA crossover strategy (9 / 20 with a 200 EMA trend filter).
 *
 * Adapted from the TradingView Pine Script strategy
 * "Long Only EMA Strategy (9/20 with 200 EMA Filter)" by `growbharat2005`
 * (catalogued in `../../algo-stategies/algo-strategies.json`, url
 * `fURZdvM1-Long-Only-EMA-Strategy-9-20-with-200-EMA-Filter`). The Pine rules
 * are:
 *
 *   longCondition = ta.crossover(ema9, ema20) and close > ema200
 *   exitCondition = ta.crossunder(close, ema20)   // acted on only while long
 *
 * This port extracts only the deterministic signal rules. It does not size
 * positions, place orders, hold credentials, or talk to a broker — it maps a
 * series of OHLCV bars to a series of `TradeSignal`s and nothing more.
 *
 * Signal timing vs. Pine: Pine's `strategy.entry` / `strategy.close` fill at
 * the NEXT bar's open by default. Here a signal is emitted at the CLOSE of the
 * bar on which the crossover is detected. A consumer that backtests these
 * signals should therefore fill at the following bar's open to reproduce the
 * Pine results; filling at the same bar's close would introduce look-ahead and
 * diverge from the original strategy.
 */
import type { TradeSignal } from 'investing-core';
import type { HistoricalQuote } from "../quote-cache-service";
/** Configuration for {@link evaluateEmaCrossover}. All periods are in bars. */
export interface EmaCrossoverConfig {
    /** Fast EMA length (Pine: 9). */
    shortPeriod: number;
    /** Slow EMA length and the exit reference (Pine: 20). */
    longPeriod: number;
    /** Trend-filter EMA length (Pine: 200). */
    trendPeriod: number;
    /**
     * Bars that must be observed (inclusive of the current bar) before any
     * actionable BUY/SELL is emitted; earlier bars are forced to HOLD. Defaults
     * to `trendPeriod` so the 200 EMA has seen a full window of data — see the
     * warm-up note on {@link evaluateEmaCrossover}.
     */
    warmupBars: number;
}
export declare const DEFAULT_EMA_CROSSOVER_CONFIG: EmaCrossoverConfig;
/**
 * The minimal bar shape this strategy reads. Both `HistoricalQuote` (returned
 * by `getHistoricalQuotes`) and `HistoricalDataPoint` (the Yahoo wrapper shape)
 * satisfy it, so recorded data from either source can be replayed unchanged.
 */
export type EmaCrossoverBar = Pick<HistoricalQuote, "date" | "close">;
export declare function normalizeEmaCrossoverConfig(config?: Partial<EmaCrossoverConfig>): EmaCrossoverConfig;
/**
 * Replay recorded bars through the long-only EMA crossover rules and return one
 * {@link TradeSignal} per input bar (same length and order as `bars`).
 *
 * Semantics, faithful to the Pine source:
 * - BUY when EMA-short crosses above EMA-long AND close is above EMA-trend, and
 *   only while flat — a second BUY is never emitted while a long is already
 *   open (Pine's default no-pyramiding `strategy.entry`).
 * - SELL when close crosses below EMA-long AND a long position is open.
 * - HOLD otherwise.
 *
 * Warm-up: the first `warmupBars` (default `trendPeriod` = 200) bars are forced
 * to HOLD so the 200 EMA has observed a full window before any trade. With
 * fewer than `warmupBars` bars the function returns all HOLD. `confidence` is 1
 * for an actionable BUY/SELL and 0 for HOLD. `timestamp` is taken from the
 * bar's own `date`, never the wall clock, so replays are deterministic.
 *
 * This is pure and offline: no network, no credentials, no order placement.
 *
 * @throws if `config` is invalid, or if any bar has a non-finite `close` or an
 * unparseable `date` — malformed data fails loudly instead of silently
 * degrading to all-HOLD.
 */
export declare function evaluateEmaCrossover(bars: readonly EmaCrossoverBar[], config?: Partial<EmaCrossoverConfig>): TradeSignal[];
//# sourceMappingURL=ema-crossover.d.ts.map