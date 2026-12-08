/**
 * Bollinger Band + RSI mean-reversion breakout strategy.
 *
 * Faithful port of the TradingView Pine Script strategy "BB + RSI Breakout
 * Strategy". The Pine rules are:
 *
 *   basis = ta.sma(close, 30)
 *   dev   = 2.0 * ta.stdev(close, 30)
 *   upper = basis + dev
 *   lower = basis - dev
 *   rsi   = ta.rsi(close, 13)
 *
 *   longCondition  = close < lower and rsi < 30   // strategy.entry("BUY",  long)
 *   shortCondition = close > upper and rsi > 70    // strategy.entry("SELL", short)
 *
 *   // Exits are limit orders tied to the entry IDs:
 *   long  take-profit = avgEntryPrice * 1.03
 *   short take-profit = avgEntryPrice * 0.97
 *   // No stop loss. Default no-pyramiding: at most one open position.
 *
 * This port extracts only the deterministic signal rules. It does not size
 * positions, place orders, hold credentials, or talk to a broker — it maps a
 * series of OHLCV bars to a series of `TradeSignal`s and nothing more. In
 * particular it is NOT an order router: the Pine take-profit is a resting limit
 * order, but {@link TradeSignal} has no field for a limit price, so a hit
 * take-profit is surfaced as a plain BUY/SELL signal whose `reasoning` states
 * the level. A backtest/execution layer owns the actual order.
 *
 * Since the strategy is bidirectional but {@link TradeSignal.action} is only
 * `BUY | SELL | HOLD` (no side / open-close discriminator), order events are
 * mapped to Pine's own fill directions and disambiguated in `reasoning`:
 *   - BUY  = open a long            (Pine strategy.entry "BUY", long)
 *   - SELL = open a short           (Pine strategy.entry "SELL", short)
 *   - SELL = close a long at its take-profit
 *   - BUY  = close a short (cover) at its take-profit
 * Read `reasoning` (or track position state yourself) to tell an entry from an
 * exit; the action alone is ambiguous.
 *
 * Signal timing vs. Pine: entries are evaluated on the CLOSE of the bar whose
 * close/RSI satisfy the entry condition — Pine's `strategy.entry` then fills at
 * the NEXT bar's open by default, so a backtest consumer should fill entries at
 * the following bar's open to reproduce the Pine results. The take-profit is a
 * resting limit: once positioned it can fill on any LATER bar whose range
 * reaches the level, so it is detected with that bar's high/low (long TP when
 * `high >= entry * longTpMult`, short TP when `low <= entry * shortTpMult`) —
 * never with close alone, which would miss intrabar fills and diverge from the
 * Pine limit order. At most one position-changing event is emitted per bar; an
 * exit and a re-entry never share a bar (a new entry is only considered once
 * flat, from the following bar).
 */
import type { TradeSignal } from 'investing-core';
import type { HistoricalQuote } from "../quote-cache-service";
/** Configuration for {@link evaluateBbRsiBreakout}. Periods are in bars. */
export interface BbRsiBreakoutConfig {
    /** Bollinger Band SMA / stdev length (Pine: 30). */
    bbPeriod: number;
    /** Bollinger Band standard-deviation multiplier (Pine: 2.0). */
    bbStdDev: number;
    /** RSI length (Pine: 13). */
    rsiPeriod: number;
    /** Long take-profit multiplier applied to entry price (Pine: 1.03). */
    longTpMult: number;
    /** Short take-profit multiplier applied to entry price (Pine: 0.97). */
    shortTpMult: number;
    /**
     * Bars that must be observed (inclusive of the current bar) before any
     * actionable signal is emitted; earlier bars are forced to HOLD. Defaults to
     * `bbPeriod` so the Bollinger window — the longest lookback, longer than the
     * RSI window — has seen a full span of data before any trade.
     */
    warmupBars: number;
}
export declare const DEFAULT_BB_RSI_BREAKOUT_CONFIG: BbRsiBreakoutConfig;
/**
 * The minimal bar shape this strategy reads. `HistoricalQuote` (returned by
 * `getHistoricalQuotes`) satisfies it, so recorded data can be replayed
 * unchanged. Unlike the close-only EMA strategy, the take-profit is a limit
 * order, so `high` and `low` are required to detect intrabar TP fills.
 */
export type BbRsiBreakoutBar = Pick<HistoricalQuote, "date" | "high" | "low" | "close">;
export declare function normalizeBbRsiBreakoutConfig(config?: Partial<BbRsiBreakoutConfig>): BbRsiBreakoutConfig;
/**
 * Replay recorded bars through the BB + RSI breakout rules and return one
 * {@link TradeSignal} per input bar (same length and order as `bars`).
 *
 * Semantics, faithful to the Pine source:
 * - BUY (open long) when `close < lowerBand && rsi < rsiOversold` while flat.
 * - SELL (open short) when `close > upperBand && rsi > rsiOverbought` while flat.
 * - SELL (close long) once long and a bar's `high >= entryPrice * longTpMult`.
 * - BUY (cover short) once short and a bar's `low <= entryPrice * shortTpMult`.
 * - HOLD otherwise. No stop loss; no pyramiding — only one open position, so
 *   the "average entry price" of the Pine source equals the single entry price.
 *
 * Warm-up: the first `warmupBars` (default `bbPeriod` = 30) bars are forced to
 * HOLD so the Bollinger window has observed a full span before any trade. With
 * fewer than `warmupBars` bars the function returns all HOLD. `confidence` is 1
 * for an actionable BUY/SELL and 0 for HOLD. `timestamp` is taken from the
 * bar's own `date`, never the wall clock, so replays are deterministic.
 *
 * The RSI oversold / overbought thresholds (30 / 70) are the Pine constants and
 * are intentionally not configurable here — changing them would change the
 * strategy, not merely tune it.
 *
 * This is pure and offline: no network, no credentials, no order placement. The
 * take-profit is reported as a BUY/SELL signal because {@link TradeSignal}
 * cannot carry a limit price; the consumer places the actual order.
 *
 * @throws if `config` is invalid, or if any bar has a non-finite
 * `close`/`high`/`low` or an unparseable `date` — malformed data fails loudly
 * instead of silently degrading to all-HOLD.
 */
export declare function evaluateBbRsiBreakout(bars: readonly BbRsiBreakoutBar[], config?: Partial<BbRsiBreakoutConfig>): TradeSignal[];
//# sourceMappingURL=bb-rsi-breakout.d.ts.map