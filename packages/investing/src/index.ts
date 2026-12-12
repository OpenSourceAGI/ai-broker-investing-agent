/**
 * Investing umbrella — re-exports workspace packages for backward compatibility.
 */
export * from "investing-db";
export * from "investing-correlate";
export * from "investing-trading-agents";
export * from "investing-alpaca";
export * from "investing-stocks";
export * from "investing-prediction";
export * from "investing-prediction-markets";
export * from "investing-algo";
export * from "investing-leaders";
export * from "investing-debate";
export * from "investing-research";
export * from "investing-strategy-signals";
export {
  predictionMarketResearch,
  reviewPredictionMarketIntent,
} from "investing-trading-agents/prediction-market-adapters";
