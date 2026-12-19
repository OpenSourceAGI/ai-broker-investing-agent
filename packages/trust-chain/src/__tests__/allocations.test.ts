import { describe, expect, it } from "vitest";
import {
  allocationSum,
  BPS_DENOMINATOR,
  normalizeAllocations,
} from "../index.js";

const A = "0x00000000000000000000000000000000000000aa";
const B = "0x00000000000000000000000000000000000000bb";

describe("normalizeAllocations", () => {
  it("assigns the unallocated remainder to cash and sums to 10_000", () => {
    const normalized = normalizeAllocations([
      { manager: A, bps: 4_000n },
      { manager: B, bps: 4_000n },
    ]);
    expect(normalized.cashBps).toBe(2_000n);
    expect(allocationSum(normalized)).toBe(BPS_DENOMINATOR);
  });

  it("keeps a full 10_000 manager allocation with zero cash", () => {
    const normalized = normalizeAllocations([{ manager: A, bps: 10_000n }]);
    expect(normalized.cashBps).toBe(0n);
    expect(allocationSum(normalized)).toBe(10_000n);
  });

  it("rejects a manager sum of 10_001 — off-by-one must fail", () => {
    expect(() =>
      normalizeAllocations([
        { manager: A, bps: 5_000n },
        { manager: B, bps: 5_001n },
      ]),
    ).toThrow(/exceed/);
  });

  it("rejects duplicates, cash-as-manager, and negative weights", () => {
    expect(() =>
      normalizeAllocations([
        { manager: A, bps: 1_000n },
        { manager: A, bps: 1_000n },
      ]),
    ).toThrow(/duplicate/);
    expect(() =>
      normalizeAllocations([
        { manager: "0x0000000000000000000000000000000000000000", bps: 1n },
      ]),
    ).toThrow(/cash/);
    expect(() => normalizeAllocations([{ manager: A, bps: -1n }])).toThrow(
      /non-negative/,
    );
  });
});
