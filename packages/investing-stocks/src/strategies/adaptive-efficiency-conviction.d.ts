/**
 * Adaptive Efficiency & Volatility-Normalized Conviction Index (AEVCI).
 *
 * A novel causal technical indicator and long-only strategy that scales
 * volatility-normalized price drift by directional path efficiency, then
 * adapts its smoothing speed to the current market regime:
 *
 *   1. Efficiency Ratio (ER_t in [0, 1]) over `period` bars:
 *        ER_t = |C_t - C_{t-N}| / sum_{i=t-N+1..t} |C_i - C_{i-1}|
 *   2. Volatility-Normalized Drift (Z_t):
 *        Z_t = (C_t - EMA_N(C_t)) / ATR_N(t)
 *   3. Adaptive Conviction (S_t):
 *        alpha_t = alphaFast * ER_t + alphaSlow * (1 - ER_t)
 *        S_t     = alpha_t * (ER_t * Z_t) + (1 - alpha_t) * S_{t-1}
 *
 * Entry / Exit (strictly causal, zero look-ahead):
 *   - BUY  when flat, S_t crosses above `entryThreshold` (+0.35), and ER_t >= `minEfficiency` (0.30).
 *   - SELL when long and either S_t crosses below `exitThreshold` (-0.10)
 *          or close drops below `peakClose - trailingAtrMult * ATR_t`.
 */
import type { TradeSignal } from 'investing-core';
import type { HistoricalQuote } from "../quote-cache-service";
export interface AevciConfig {
    /** Lookback window for Efficiency Ratio, EMA baseline, and ATR (default: 14). */
    period: number;
    /** Fast adaptive smoothing factor in trending regimes (default: 0.45). */
    fastAlpha: number;
    /** Slow adaptive smoothing factor in choppy regimes (default: 0.08). */
    slowAlpha: number;
    /** Minimum directional efficiency required to enter a long trade (default: 0.30). */
    minEfficiency: number;
    /** Conviction threshold above which a BUY signal fires (default: 0.35). */
    entryThreshold: number;
    /** Conviction threshold below which a momentum exit fires (default: -0.10). */
    exitThreshold: number;
    /** ATR multiple for the volatility-adjusted trailing stop (default: 2.5). */
    trailingAtrMult: number;
    /** Minimum bars observed before any actionable BUY/SELL is emitted. */
    warmupBars: number;
}
export declare const DEFAULT_AEVCI_CONFIG: AevciConfig;
export type AevciBar = Pick<HistoricalQuote, "date" | "close" | "high" | "low">;
export interface AevciPoint {
    date: string;
    efficiency: number;
    atr: number;
    rawConviction: number;
    conviction: number;
}
export declare function normalizeAevciConfig(config?: Partial<AevciConfig>): AevciConfig;
/** Computes the causal AEVCI indicator series over chronological OHLC bars. */
export declare function computeAevciSeries(bars: readonly AevciBar[], config?: Partial<AevciConfig>): AevciPoint[];
/** Evaluates AEVCI over OHLC bars and emits deterministic `TradeSignal`s. */
export declare function evaluateAevciStrategy(bars: readonly AevciBar[], config?: Partial<AevciConfig>): TradeSignal[];
//# sourceMappingURL=adaptive-efficiency-conviction.d.ts.map