import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isXgbAvailable,
  loadXgb,
  XgbUnavailableError,
  predictFuture,
  saveModel,
  loadModel,
  trainModels,
} from "../src/correlate/predict-statistics";

const originalPlatform = process.platform;

function stubPlatform(platform: NodeJS.Platform) {
  Object.defineProperty(process, "platform", {
    configurable: true,
    value: platform,
  });
}

afterEach(() => {
  stubPlatform(originalPlatform);
  vi.restoreAllMocks();
});

describe("isXgbAvailable", () => {
  it("is true on linux", () => {
    stubPlatform("linux");
    expect(isXgbAvailable()).toBe(true);
  });

  it("is true on darwin", () => {
    stubPlatform("darwin");
    expect(isXgbAvailable()).toBe(true);
  });

  it("is false on win32", () => {
    stubPlatform("win32");
    expect(isXgbAvailable()).toBe(false);
  });
});

describe("loadXgb", () => {
  it("rejects with XgbUnavailableError on Windows without importing the native module", async () => {
    stubPlatform("win32");
    await expect(loadXgb()).rejects.toBeInstanceOf(XgbUnavailableError);
    await expect(loadXgb()).rejects.toMatchObject({
      code: "XGB_UNAVAILABLE",
      message: expect.stringContaining("win32"),
    });
  });
});

describe("correlate callers on unsupported platforms", () => {
  it("trainModels throws instead of loading xgboost_node", async () => {
    stubPlatform("win32");
    await expect(
      trainModels([{ a: 1, target: 2 }], "target", { featuresToUse: ["a"] })
    ).rejects.toBeInstanceOf(XgbUnavailableError);
  });

  it("predictFuture throws instead of loading xgboost_node", async () => {
    stubPlatform("win32");
    await expect(
      predictFuture([{ a: 1 }], { featuresToUse: ["a"] })
    ).rejects.toBeInstanceOf(XgbUnavailableError);
  });

  it("saveModel / loadModel throw instead of loading xgboost_node", async () => {
    stubPlatform("win32");
    await expect(saveModel("/tmp/model.bin")).rejects.toBeInstanceOf(
      XgbUnavailableError
    );
    await expect(loadModel("/tmp/model.bin")).rejects.toBeInstanceOf(
      XgbUnavailableError
    );
  });
});

describe("correlate barrel import", () => {
  it("exports the platform guard without a static xgboost_node import", async () => {
    // Importing the barrel must succeed even when the native package is absent.
    const mod = await import("../src/correlate/predict-statistics");
    expect(typeof mod.isXgbAvailable).toBe("function");
    expect(typeof mod.loadXgb).toBe("function");
    expect(typeof mod.trainModels).toBe("function");
    expect(typeof mod.calculateRollingStats).toBe("function");
  });
});
