import { describe, it, expect } from "vitest"
import {
  clampLogicalRange,
  intervalForSpan,
  logicalRangesEqual,
  shiftLogicalRangeAfterPrepend,
  visibleWindow,
  warmupSeconds,
} from "../chart-zoom"

const DAY = 86_400

describe("intervalForSpan", () => {
  it("picks finer bars as the window narrows", () => {
    expect(intervalForSpan(1)).toBe("5m")
    expect(intervalForSpan(7)).toBe("15m")
    expect(intervalForSpan(30)).toBe("1h")
    expect(intervalForSpan(365)).toBe("1d")
    expect(intervalForSpan(365 * 5)).toBe("1wk")
  })
})

describe("warmupSeconds", () => {
  it("pads every interval by at least 35 bars", () => {
    expect(warmupSeconds("1d")).toBeGreaterThanOrEqual(35 * DAY)
    expect(warmupSeconds("1wk")).toBeGreaterThanOrEqual(35 * 7 * DAY)
    expect(warmupSeconds("1h")).toBeGreaterThanOrEqual(35 * 3600)
  })
})

describe("visibleWindow", () => {
  const times = Array.from({ length: 100 }, (_, i) => 1_700_000_000 + i * DAY)
  const now = times[99] + 10 * DAY

  it("maps an inner range to the bars it covers", () => {
    expect(visibleWindow(times, { from: 10, to: 20 }, now)).toEqual({ fromSec: times[10], toSec: times[20] })
  })

  it("extrapolates past the first bar when zoomed out", () => {
    const w = visibleWindow(times, { from: -50, to: 99 }, now)!
    expect(w.fromSec).toBe(times[0] - 50 * DAY)
    expect(w.toSec).toBe(times[99])
  })

  it("caps the end at now", () => {
    expect(visibleWindow(times, { from: 0, to: 200 }, now)!.toSec).toBe(now)
  })

  it("returns null for no bars or an empty window", () => {
    expect(visibleWindow([], { from: 0, to: 1 }, now)).toBeNull()
    expect(visibleWindow(times, { from: 5, to: 5 }, now)).toBeNull()
  })
})

describe("clampLogicalRange", () => {
  it("returns null with no bars", () => {
    expect(clampLogicalRange({ from: 0, to: 10 }, 0)).toBeNull()
  })

  it("fills the width when the window is wider than the series", () => {
    expect(clampLogicalRange({ from: -20, to: 150 }, 100)).toEqual({ from: 0, to: 99 })
  })

  it("caps a right overshoot at the last bar, keeping the span", () => {
    // Window of 20 bars ending past the series → slide left onto the last bar.
    expect(clampLogicalRange({ from: 90, to: 110 }, 100)).toEqual({ from: 79, to: 99 })
  })

  it("caps a left overshoot at the first bar, keeping the span", () => {
    expect(clampLogicalRange({ from: -10, to: 10 }, 100)).toEqual({ from: 0, to: 20 })
  })

  it("leaves an in-bounds window alone", () => {
    expect(clampLogicalRange({ from: 10, to: 40 }, 100)).toEqual({ from: 10, to: 40 })
  })
})

describe("logicalRangesEqual", () => {
  it("treats tiny float drift as equal", () => {
    expect(logicalRangesEqual({ from: 1, to: 2 }, { from: 1 + 1e-6, to: 2 })).toBe(true)
    expect(logicalRangesEqual({ from: 1, to: 2 }, { from: 1.5, to: 2 })).toBe(false)
  })
})

describe("shiftLogicalRangeAfterPrepend", () => {
  it("shifts both edges by the number of prepended bars", () => {
    expect(shiftLogicalRangeAfterPrepend({ from: 5, to: 25 }, 40)).toEqual({ from: 45, to: 65 })
  })

  it("is a no-op when nothing was prepended", () => {
    expect(shiftLogicalRangeAfterPrepend({ from: 5, to: 25 }, 0)).toEqual({ from: 5, to: 25 })
  })
})
