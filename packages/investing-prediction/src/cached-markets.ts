/**
 * In-memory market cache used by the price-movement detector.
 * Kept separate from `sync/` so `../cached-markets` is not confused with the
 * Polymarket sync modules in that directory.
 */
import { Market } from "./types";

export function getCachedMarkets(): Market[] {
  return [];
}

export function getMarketById(id: string): Market | undefined {
  return undefined;
}
