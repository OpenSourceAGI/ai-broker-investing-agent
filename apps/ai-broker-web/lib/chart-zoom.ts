/**
 * Pure helpers behind the stock chart's zoom behaviour: which bar size suits
 * a visible window, which dates a visible logical range covers, how much
 * history to load ahead of a window so indicators are warmed up inside it,
 * and how to clamp a logical range so the series fills the chart width
 * without empty gutters past either end of the loaded bars.
 */

const DAY = 86_400

/**
 * Time-scale options that keep the series filling the chart width: no empty
 * gutter before the first bar or after the latest bar (including into the
 * future). With both edges fixed, lightweight-charts widens bar spacing when
 * zoomed out so the loaded bars always span the pane.
 */
export const FILL_TIME_SCALE = {
  rightOffset: 0,
  fixLeftEdge: true,
  fixRightEdge: true,
} as const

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

/**
 * Clamp a visible logical range so it stays inside the loaded bars.
 *
 * - Cap the future: `to` never past the last bar.
 * - Cap the past: `from` never before the first bar.
 * - When the window is wider than the series, return the full series so the
 *   bars fill the chart width instead of leaving empty side gutters.
 *
 * Returns null when there are no bars.
 */
export function clampLogicalRange(
  range: { from: number; to: number },
  barCount: number,
): { from: number; to: number } | null {
  if (barCount <= 0) return null
  const last = barCount - 1
  if (last === 0) return { from: 0, to: 0 }

  const span = Math.max(range.to - range.from, 0)
  // Wider than (or equal to) the series: fill the pane with every bar.
  if (span >= last) return { from: 0, to: last }

  // Prefer pinning the right edge when the window spills into empty future,
  // then pin the left edge if that pushed us before the first bar.
  let to = Math.min(range.to, last)
  let from = to - span
  if (from < 0) {
    from = 0
    to = Math.min(last, span)
  }
  return { from, to }
}

/** True when two logical ranges match within `epsilon` bar indices. */
export function logicalRangesEqual(
  a: { from: number; to: number },
  b: { from: number; to: number },
  epsilon = 1e-4,
): boolean {
  return Math.abs(a.from - b.from) < epsilon && Math.abs(a.to - b.to) < epsilon
}

/**
 * After older bars are prepended, shift a previously visible logical range by
 * `prepended` so the same dates stay on screen.
 */
export function shiftLogicalRangeAfterPrepend(
  range: { from: number; to: number },
  prepended: number,
): { from: number; to: number } {
  if (prepended <= 0) return range
  return { from: range.from + prepended, to: range.to + prepended }
}
