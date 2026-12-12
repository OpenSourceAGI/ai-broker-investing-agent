/**
 * @file xgb.ts
 * @description Platform-guarded loader for the optional `xgboost_node` native binding.
 *
 * `xgboost_node` only ships for linux/darwin (x64/arm64). On Windows (and other
 * unsupported platforms) the package is skipped at install time via
 * optionalDependencies, and this module refuses to import it so callers can
 * skip correlation instead of crashing at module load.
 */

/** Platforms where the published `xgboost_node` binary is available. */
const XGB_PLATFORMS = new Set(["linux", "darwin"]);

/** Subset of the `xgboost_node` API used by correlate/. */
export type XgbApi = {
  train(
    features: number[][],
    labels: number[],
    params: Record<string, unknown>
  ): Promise<void>;
  predict(features: number[][]): Promise<number[]>;
  saveModel(path: string): Promise<void>;
  loadModel(path: string): Promise<void>;
};

let cached: XgbApi | null = null;
let loadPromise: Promise<XgbApi> | null = null;

/**
 * Whether the current runtime can use `xgboost_node`.
 * Check this before calling train/predict/save/load on Windows.
 */
export function isXgbAvailable(): boolean {
  return XGB_PLATFORMS.has(process.platform);
}

/**
 * Clear error when XGBoost correlation is requested on an unsupported OS.
 */
export class XgbUnavailableError extends Error {
  readonly code = "XGB_UNAVAILABLE" as const;

  constructor(platform: string = process.platform) {
    super(
      `xgboost_node is not available on ${platform}. ` +
        `Correlation/XGBoost features require Linux or macOS; ` +
        `skip them on Windows or run under WSL2/Linux.`
    );
    this.name = "XgbUnavailableError";
  }
}

/**
 * Dynamically import `xgboost_node` only on supported platforms.
 * Caches the module after the first successful load.
 */
export async function loadXgb(): Promise<XgbApi> {
  if (!isXgbAvailable()) {
    throw new XgbUnavailableError();
  }
  if (cached) {
    return cached;
  }
  if (!loadPromise) {
    loadPromise = (async () => {
      // Dynamic specifier keeps the native binding out of the static graph so
      // importing correlate/ (and the investing barrel) is safe on Windows.
      const specifier = "xgboost_node";
      const mod = await import(specifier);
      const api = (mod.default ?? mod) as XgbApi;
      cached = api;
      return api;
    })().catch((err) => {
      loadPromise = null;
      throw err;
    });
  }
  return loadPromise;
}
