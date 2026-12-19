/**
 * Protocol risk limits. These numbers match `RiskGuard.sol`.
 * Do not loosen a cap, widen slippage, or delay the drawdown breaker.
 *
 * Comparisons pinned by tests:
 * - position allowed when `positionBps <= MAX_POSITION_BPS` (2_000)
 * - slippage allowed when `slippageBps <= MAX_SLIPPAGE_BPS` (50)
 * - drawdown trips when `drawdownBps >= MAX_DRAWDOWN_BPS` (2_000)
 * - leverage allowed when `leverageBps <= MAX_LEVERAGE_BPS` (10_000)
 */
export const BPS_DENOMINATOR = 10_000n;
export const MAX_POSITION_BPS = 2_000n;
export const MAX_SLIPPAGE_BPS = 50n;
export const MAX_DRAWDOWN_BPS = 2_000n;
export const MAX_LEVERAGE_BPS = 10_000n;
export const MIN_MANAGER_BOND = 1_000n * 10n ** 18n;

export function drawdownBps(highWaterNav: bigint, currentNav: bigint): bigint {
  if (highWaterNav === 0n || currentNav >= highWaterNav) return 0n;
  return ((highWaterNav - currentNav) * BPS_DENOMINATOR) / highWaterNav;
}

export function drawdownTripped(highWaterNav: bigint, currentNav: bigint): boolean {
  return drawdownBps(highWaterNav, currentNav) >= MAX_DRAWDOWN_BPS;
}
