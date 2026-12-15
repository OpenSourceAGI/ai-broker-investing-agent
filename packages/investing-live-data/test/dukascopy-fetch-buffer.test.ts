import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DUKASCOPY_FETCH_HEADERS,
  fetchDukascopyBuffer,
  getRealTimeData,
} from "investing-live-data";

describe("fetchDukascopyBuffer", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends browser-like chart.dukascopy.com headers", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const buf = await fetchDukascopyBuffer(
      "https://jetta.dukascopy.com/v1/candles/minute/USA500.IDX-USD/BID/2026/12/14",
    );
    expect(buf.length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("jetta.dukascopy.com"),
      expect.objectContaining({
        headers: DUKASCOPY_FETCH_HEADERS,
        redirect: "error",
      }),
    );
  });

  it("rejects AWS WAF challenge responses instead of launching Chrome", async () => {
    fetchMock.mockResolvedValue(
      new Response("<html>challenge</html>", {
        status: 202,
        headers: {
          "content-type": "text/html",
          "x-amzn-waf-action": "challenge",
        },
      }),
    );

    await expect(
      fetchDukascopyBuffer("https://jetta.dukascopy.com/v1/candles/minute/x"),
    ).rejects.toThrow(/WAF challenge/);
  });
});

describe("getRealTimeData with a failing buffer fetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns success:false without throwing when every URL is challenged", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response("challenge", {
          status: 202,
          headers: {
            "content-type": "text/html",
            "x-amzn-waf-action": "challenge",
          },
        }),
      ),
    );
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = await getRealTimeData({
      instrument: "usa500idxusd",
      timeframe: "m15",
      last: 5,
    });

    expect(result.success).toBe(false);
    expect(result.error).toBeTruthy();
  });
});
