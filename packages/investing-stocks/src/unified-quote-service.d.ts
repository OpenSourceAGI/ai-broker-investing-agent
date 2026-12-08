/**
 * Unified Quote Service
 * Combines yfinance and alpaca APIs with automatic fallback
 * Priority: cache -> alpaca (10s timeout) -> yfinance
 * Caches all fetched quotes to database
 *
 * Note: alpaca is preferred for faster response times
 */
import { type HistoricalQuote } from "./quote-cache-service";
export interface HistoricalDataResponse {
    success: boolean;
    symbol?: string;
    data?: {
        quotes: HistoricalQuote[];
        meta?: {
            symbol: string;
            cachedCount: number;
            fetchedCount: number;
            source: "cache" | "alpaca" | "mixed";
        };
    };
    error?: string;
}
export interface NormalizedQuote {
    symbol: string;
    price: number;
    change: number | null;
    changePercent: number | null;
    open: number | null;
    high: number | null;
    low: number | null;
    previousClose: number | null;
    volume: number | null;
    marketCap: number | null;
    currency: string | null;
    name: string | null;
    exchange: string | null;
    timestamp: Date;
    source: "yfinance" | "finnhub" | "alpaca";
}
export interface NormalizedQuotes {
    quotes: NormalizedQuote[];
    source: "yfinance" | "finnhub" | "alpaca" | "mixed";
    timestamp: Date;
}
export interface QuoteServiceResponse {
    success: boolean;
    data?: NormalizedQuote;
    error?: string;
}
export interface QuotesServiceResponse {
    success: boolean;
    data?: NormalizedQuotes;
    error?: string;
}
/**
 * Unified Quote Service Class
 */
export declare class UnifiedQuoteService {
    /**
     * Get a single stock quote with automatic fallback
     * Tries: cache -> alpaca (10s timeout) -> yfinance
     * @param symbol - Stock symbol to fetch
     * @param options - Options object with useCache flag (default: true) and cacheTTL in milliseconds
     */
    getQuote(rawSymbol: string, options?: {
        useCache?: boolean;
        cacheTTL?: number;
    }): Promise<QuoteServiceResponse>;
    /**
     * Get multiple stock quotes with automatic fallback
     * Tries: cache -> individual fetch (alpaca -> yfinance)
     * @param symbols - Array of stock symbols to fetch
     * @param options - Options object with useCache flag (default: true) and cacheTTL in milliseconds
     */
    getQuotes(symbols: string[], options?: {
        useCache?: boolean;
        cacheTTL?: number;
    }): Promise<QuotesServiceResponse>;
    /**
     * Get historical quotes with smart caching
     * Strategy:
     * 1. Fetch all cached historical data for the date range
     * 2. Identify missing dates (gaps in the cache)
     * 3. Only fetch missing dates from Alpaca API
     * 4. Cache policy: Historical data is permanent, only recent days (last 2 trading days) may need refresh
     *
     * @param symbol - Stock symbol to fetch
     * @param startDate - Start date (YYYY-MM-DD or Date)
     * @param endDate - End date (YYYY-MM-DD or Date)
     * @param options - Options object with forceRefreshRecent flag to refresh last N days
     */
    getHistoricalQuotes(symbol: string, startDate: string | Date, endDate: string | Date, options?: {
        forceRefreshRecent?: boolean;
    }): Promise<HistoricalDataResponse>;
    /**
     * Generate approximate trading dates between start and end
     * Excludes weekends (Saturday and Sunday)
     * Note: Does not account for holidays - API will return fewer days
     */
    private generateTradingDates;
    /**
     * Get quote with explicit source preference
     */
    getQuoteFromSource(symbol: string, source: "yfinance" | "finnhub" | "alpaca"): Promise<QuoteServiceResponse>;
}
export declare const unifiedQuoteService: UnifiedQuoteService;
/**
 * Options accepted by the quote helpers.
 *
 * `cacheTTL` belongs in the type: the methods behind these wrappers have always
 * taken it and callers have always passed it, but omitting it here made every
 * such call a type error.
 */
export interface GetQuoteOptions {
    /** Read from the quote cache before calling a provider. Defaults to true. */
    useCache?: boolean;
    /** Maximum age in ms for a cached quote to count as fresh. */
    cacheTTL?: number;
}
export declare function getQuote(symbol: string, options?: GetQuoteOptions): Promise<QuoteServiceResponse>;
export declare function getQuotes(symbols: string[], options?: GetQuoteOptions): Promise<QuotesServiceResponse>;
export declare function getQuoteFromSource(symbol: string, source: "yfinance" | "finnhub" | "alpaca"): Promise<QuoteServiceResponse>;
export declare function getHistoricalQuotes(symbol: string, startDate: string | Date, endDate: string | Date, options?: {
    forceRefreshRecent?: boolean;
}): Promise<HistoricalDataResponse>;
export default unifiedQuoteService;
//# sourceMappingURL=unified-quote-service.d.ts.map