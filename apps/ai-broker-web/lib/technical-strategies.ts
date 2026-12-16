export interface TechnicalStrategyDefinition {
  id: string;
  name: string;
  description: string;
}

export const TECHNICAL_STRATEGIES = [
  {
    id: "buy-hold",
    name: "Buy Hold",
    description: "Buy once and hold the asset for the full backtest period.",
  },
  {
    id: "awesome-oscillator",
    name: "Awesome Oscillator",
    description:
      "Uses the Awesome Oscillator to identify changes in market momentum.",
  },
  {
    id: "rsi-2",
    name: "RSI 2",
    description:
      "Uses a two-period relative strength index for short-term mean-reversion signals.",
  },
  {
    id: "ichimoku-cloud",
    name: "Ichimoku Cloud",
    description:
      "Uses Ichimoku Cloud levels to identify trend and momentum signals.",
  },
  {
    id: "stochastic-oscillator",
    name: "Stochastic Oscillator",
    description:
      "Uses the stochastic oscillator to identify momentum reversals.",
  },
  {
    id: "williams-r",
    name: "Williams R",
    description:
      "Uses Williams %R to identify overbought and oversold conditions.",
  },
  {
    id: "apo",
    name: "Absolute Price Oscillator (APO)",
    description:
      "Compares fast and slow moving averages with the Absolute Price Oscillator.",
  },
  {
    id: "aroon",
    name: "Aroon Strategy",
    description: "Uses Aroon indicators to identify emerging trends.",
  },
  {
    id: "bop",
    name: "Balance of Power (BOM)",
    description:
      "Uses Balance of Power to compare buying and selling pressure.",
  },
  {
    id: "cfo",
    name: "Chande Forecast Oscillator (CFO)",
    description:
      "Uses the Chande Forecast Oscillator to compare price with its forecast.",
  },
  {
    id: "kdj",
    name: "KDJ Strategy",
    description: "Uses KDJ oscillator signals to identify momentum changes.",
  },
  {
    id: "macd",
    name: "MACD Strategy",
    description: "Uses moving-average convergence and divergence signals.",
  },
  {
    id: "psar",
    name: "Parabolic SAR",
    description: "Uses Parabolic SAR reversals to follow price trends.",
  },
  {
    id: "typical-price",
    name: "Typical Price",
    description:
      "Uses the average of high, low, and close prices to generate signals.",
  },
  {
    id: "vortex",
    name: "Vortex Strategy",
    description:
      "Uses positive and negative Vortex indicators to identify trend direction.",
  },
  {
    id: "acceleration-bands",
    name: "Acceleration Bands",
    description: "Uses Acceleration Bands to identify volatility breakouts.",
  },
  {
    id: "bollinger-bands",
    name: "Bollinger Bands",
    description:
      "Uses Bollinger Bands to identify price movement relative to volatility.",
  },
  {
    id: "projection-oscillator",
    name: "Projection Oscillator",
    description:
      "Uses the Projection Oscillator to measure price within its projected range.",
  },
  {
    id: "cmf",
    name: "Chaikin Money Flow (CMF)",
    description:
      "Uses Chaikin Money Flow to measure volume-weighted buying and selling pressure.",
  },
  {
    id: "emv",
    name: "Ease of Movement (EMV)",
    description: "Uses Ease of Movement to relate price movement to volume.",
  },
  {
    id: "force-index",
    name: "Force Index",
    description:
      "Uses Force Index to combine price direction, magnitude, and volume.",
  },
  {
    id: "mfi",
    name: "Money Flow Index",
    description:
      "Uses the Money Flow Index to measure price and volume momentum.",
  },
  {
    id: "nvi",
    name: "Negative Volume Index (NVI)",
    description:
      "Uses the Negative Volume Index to track price changes on lower-volume periods.",
  },
  {
    id: "vwap",
    name: "Volume Weighted Average Price",
    description:
      "Uses volume-weighted average price as a reference for price signals.",
  },
] as const satisfies readonly TechnicalStrategyDefinition[];

export const TECHNICAL_STRATEGY_NAME_BY_ID: Readonly<Record<string, string>> =
  Object.fromEntries(TECHNICAL_STRATEGIES.map(({ id, name }) => [id, name]));

export const TECHNICAL_STRATEGY_ID_BY_NAME: Readonly<Record<string, string>> =
  Object.fromEntries(TECHNICAL_STRATEGIES.map(({ id, name }) => [name, id]));

/**
 * Strategies ported in this repository (packages/investing/src/stocks/strategies)
 * rather than supplied by `indicatorts`. They are backtested by the same
 * technical backtest route, through `lib/custom-backtest-strategies.ts`.
 */
export const CUSTOM_TECHNICAL_STRATEGIES = [
  {
    id: "ema-crossover",
    name: "EMA Crossover (9/20, 200 EMA Filter)",
    description:
      "Long-only: buys when EMA 9 crosses above EMA 20 while price is above EMA 200, and exits when price closes below EMA 20.",
  },
  {
    id: "bb-rsi-breakout",
    name: "BB + RSI Breakout",
    description:
      "Buys when price closes below the lower 30-period Bollinger Band with RSI(13) under 30, and takes profit 3% above entry. The short leg of the original Pine strategy is skipped because this backtest is long-only.",
  },
  {
    id: "adaptive-efficiency-conviction",
    name: "Adaptive Efficiency Conviction (AEVCI)",
    description:
      "Novel causal indicator that weights volatility-normalized price drift by directional path efficiency, adapts smoothing speed to market chop, and exits via conviction reversal or 2.5x ATR trailing stop.",
  },
  {
    id: "capitulation-z",
    name: "Capitulation Z (experimental)",
    description:
      "Long-only dip buy. Scores the last 3 days' log return in units of the prior 20 days' volatility, buys when that z crosses below -2 with price above its 200-day average, and sells once z recovers to +0.5 or after 8 bars. Experimental: it showed no edge after costs on a 10-symbol 2010-2021 holdout (PR #241).",
  },
] as const satisfies readonly TechnicalStrategyDefinition[];

/** Every strategy the Algo Strategies tab can backtest. */
export const BACKTESTABLE_STRATEGIES: readonly TechnicalStrategyDefinition[] = [
  ...TECHNICAL_STRATEGIES,
  ...CUSTOM_TECHNICAL_STRATEGIES,
];

export const BACKTESTABLE_STRATEGY_IDS: ReadonlySet<string> = new Set(
  BACKTESTABLE_STRATEGIES.map(({ id }) => id),
);
