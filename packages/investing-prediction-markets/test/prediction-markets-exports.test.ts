import { describe, it, expect } from "vitest";

// correlate/ loads via a guarded dynamic import, so the investing barrel no
// longer requires mocking xgboost_node for Windows-safe export checks.
import * as predictionMarkets from 'investing-prediction-markets';
import * as investing from 'investing';

describe("prediction-markets module", () => {
  const names = [
    "runEventAnalysisAgent",
    "runBookmakerAgent",
    "runMapperAgent",
    "runKalshiMomentumPaperAgent",
    "runKalshiMomentumPaperAgentWithResearch",
    "createKalshiMomentumState",
    "findArbitrage",
    "getEvents",
  ] as const;

  it.each(names)("exports %s from investing/prediction-markets", (name) => {
    expect(typeof (predictionMarkets as Record<string, unknown>)[name]).toBe("function");
  });

  it.each(names)("re-exports %s from the investing barrel", (name) => {
    expect((investing as Record<string, unknown>)[name]).toBe(
      (predictionMarkets as Record<string, unknown>)[name],
    );
  });
});

describe("investing umbrella adapters", () => {
  it("re-exports prediction-market research adapters", () => {
    expect(typeof investing.predictionMarketResearch).toBe("function");
    expect(typeof investing.reviewPredictionMarketIntent).toBe("function");
  });
});
