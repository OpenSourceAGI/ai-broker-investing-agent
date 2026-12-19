import { describe, expect, it } from "vitest";
import {
  MAX_DRAWDOWN_BPS,
  MAX_LEVERAGE_BPS,
  MAX_POSITION_BPS,
  MAX_SLIPPAGE_BPS,
  drawdownBps,
  drawdownTripped,
} from "../index.js";

describe("pinned risk limits", () => {
  it("pins the protocol caps so a silent widening fails", () => {
    expect(MAX_POSITION_BPS).toBe(2_000n);
    expect(MAX_SLIPPAGE_BPS).toBe(50n);
    expect(MAX_DRAWDOWN_BPS).toBe(2_000n);
    expect(MAX_LEVERAGE_BPS).toBe(10_000n);
  });

  it("trips the drawdown breaker at 2_000 bps and not at 1_999", () => {
    const hwm = 10_000n * 10n ** 18n;
    const nav1999 = 8_001n * 10n ** 18n;
    const nav2000 = 8_000n * 10n ** 18n;
    expect(drawdownBps(hwm, nav1999)).toBe(1_999n);
    expect(drawdownTripped(hwm, nav1999)).toBe(false);
    expect(drawdownBps(hwm, nav2000)).toBe(2_000n);
    expect(drawdownTripped(hwm, nav2000)).toBe(true);
  });
});
