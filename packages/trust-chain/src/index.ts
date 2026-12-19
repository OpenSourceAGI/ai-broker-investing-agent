export {
  BPS_DENOMINATOR,
  MAX_POSITION_BPS,
  MAX_SLIPPAGE_BPS,
  MAX_DRAWDOWN_BPS,
  MAX_LEVERAGE_BPS,
  MIN_MANAGER_BOND,
  drawdownBps,
  drawdownTripped,
} from "./risk-limits.js";
export {
  normalizeAllocations,
  allocationSum,
  type ManagerWeight,
  type NormalizedAllocation,
} from "./allocations.js";

/** Launch mint is 60% of MAX_SUPPLY; the remaining 40% is the emission cap. */
export const TRUST_MAX_SUPPLY = 1_000_000_000n * 10n ** 18n;
export const TRUST_ECOSYSTEM_PERCENT = 30n;
export const TRUST_TREASURY_PERCENT = 20n;
export const TRUST_TEAM_PERCENT = 10n;
export const TRUST_EMISSION_PERCENT = 40n;
export const TRUST_LAUNCH_PERCENT =
  TRUST_ECOSYSTEM_PERCENT + TRUST_TREASURY_PERCENT + TRUST_TEAM_PERCENT;
