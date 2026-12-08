/** Per-request timeout for upstream market-data providers. */
export declare const PROVIDER_TIMEOUT_MS = 10000;
/**
 * Map interval from various formats to Finnhub format
 */
export declare function mapInterval(interval?: string): string;
/**
 * Convert date to Unix timestamp
 */
export declare function toUnixTimestamp(date: string | Date): number;
/**
 * Generic fetch function for Finnhub API
 */
export declare function finnhubFetch<T>(endpoint: string, params?: Record<string, string>): Promise<T>;
/**
 * Map interval to Alpaca timeframe format
 */
export declare function mapIntervalToAlpacaTimeframe(interval: string): string;
/** Bar sizes Yahoo's chart endpoint accepts. */
export type YahooChartInterval = "1m" | "2m" | "5m" | "15m" | "30m" | "60m" | "90m" | "1h" | "1d" | "1wk" | "1mo";
/**
 * Map interval to a Yahoo Finance chart() interval.
 * `yahooFinance.getHistorical` is built on chart(), which also serves
 * intraday bars, so a zoomed-in chart (5m/15m/1h) can still fall back to
 * Yahoo when Finnhub and Alpaca have nothing. Unknown intervals return null.
 */
export declare function mapIntervalToYahoo(interval?: string): YahooChartInterval | null;
/**
 * Get Alpaca API credentials from environment
 */
export declare function getAlpacaCredentials(): {
    apiKey: string;
    secretKey: string;
};
/**
 * Format date as RFC-3339 (ISO 8601)
 */
export declare function formatDateRFC3339(date: Date): string;
/**
 * Format date as YYYY-MM-DD
 */
export declare function formatDateYYYYMMDD(date: Date): string;
/**
 * Get Finnhub API key
 */
export declare function getFinnhubApiKey(): string;
//# sourceMappingURL=finnhub-utils.d.ts.map