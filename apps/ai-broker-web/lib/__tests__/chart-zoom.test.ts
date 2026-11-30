import { describe, it, expect } from "vitest"
import { intervalForSpan, visibleWindow, warmupSeconds } from "../chart-zoom"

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
