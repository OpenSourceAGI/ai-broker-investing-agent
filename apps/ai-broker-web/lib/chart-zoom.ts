/**
 * Pure helpers behind the stock chart's zoom behaviour: which bar size suits
 * a visible window, which dates a visible logical range covers, and how much
 * history to load ahead of a window so indicators are warmed up inside it.
 */

const DAY = 86_400

/**
 * Pick the bar size that suits a visible window of `spanDays`.
 *
 * Zooming does not change the data underneath it, so a chart loaded at daily
 * bars stays daily however far in you go. Matching the interval to the span
 * means zooming in actually resolves more detail.
 */
export function intervalForSpan(spanDays: number): string {
  if (spanDays <= 2) return "5m"
  if (spanDays <= 10) return "15m"
  if (spanDays <= 60) return "1h"
  if (spanDays <= 365 * 3) return "1d"
  return "1wk"
}

/**
 * Calendar seconds of history to load before a window at `interval`, so the
 * slowest indicator (MACD 26 + 9) has its warm-up bars before the first bar on
 * screen. Intraday pads allow for nights and weekends.
 */
export function warmupSeconds(interval: string): number {
  switch (interval) {
    case "5m": return 2 * DAY
    case "15m": return 4 * DAY
    case "1h": return 14 * DAY
    case "1wk": return 400 * DAY
    default: return 70 * DAY
  }
}

/**
 * The dates (unix seconds) a visible logical range covers over bars at
 * `times`. Logical indices beyond either end of the loaded bars are
 * extrapolated with the average bar width, so a window zoomed out past the
 * data reflects the empty space on screen rather than the data already loaded.
 * The end is capped at `nowSec`.
 */
export function visibleWindow(
  times: number[],
  range: { from: number; to: number },
  nowSec: number,
): { fromSec: number; toSec: number } | null {
  const count = times.length
  if (count === 0) return null
  const firstSec = times[0]
  const lastSec = times[count - 1]
  const barSec = count > 1 ? (lastSec - firstSec) / (count - 1) : DAY

  const fromSec = range.from < 0
    ? firstSec + range.from * barSec
    : times[Math.min(count - 1, Math.floor(range.from))]
  const toSec = Math.min(
    nowSec,
    range.to > count - 1
      ? lastSec + (range.to - (count - 1)) * barSec
      : times[Math.max(0, Math.ceil(range.to))],
  )
  if (!Number.isFinite(fromSec) || !Number.isFinite(toSec) || toSec <= fromSec) return null
  return { fromSec, toSec }
}
