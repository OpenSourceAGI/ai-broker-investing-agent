import { BPS_DENOMINATOR } from "./risk-limits.js";

export type ManagerWeight = {
  manager: string;
  bps: bigint;
};

export type NormalizedAllocation = {
  managers: ManagerWeight[];
  cashBps: bigint;
};

/**
 * Manager weights may sum to at most 10_000 bps. Remainder is cash.
 * A sum above 10_000 is rejected — the same rule TrustAllocator enforces.
 */
export function normalizeAllocations(weights: ManagerWeight[]): NormalizedAllocation {
  const seen = new Set<string>();
  const managers: ManagerWeight[] = [];
  let managerSum = 0n;

  for (const weight of weights) {
    const key = weight.manager.toLowerCase();
    if (key === "0x0000000000000000000000000000000000000000") {
      throw new Error("cash is the remainder, not a manager address");
    }
    if (seen.has(key)) {
      throw new Error(`duplicate manager ${weight.manager}`);
    }
    seen.add(key);
    if (weight.bps < 0n) {
      throw new Error("allocation bps must be non-negative");
    }
    if (weight.bps === 0n) continue;
    managerSum += weight.bps;
    if (managerSum > BPS_DENOMINATOR) {
      throw new Error(`allocations exceed ${BPS_DENOMINATOR} bps`);
    }
    managers.push(weight);
  }

  return {
    managers,
    cashBps: BPS_DENOMINATOR - managerSum,
  };
}

export function allocationSum(normalized: NormalizedAllocation): bigint {
  return (
    normalized.cashBps +
    normalized.managers.reduce((sum, weight) => sum + weight.bps, 0n)
  );
}
