/**
 * Stock Quote Cache Service
 * Handles caching of stock quotes, fundamentals, and historical data
 */
import type { NormalizedQuote } from "./unified-quote-service";
/** Default freshness window for a cached quote when the caller names none. */
export declare const QUOTE_CACHE_TTL: number;
export interface CachedQuote {
    symbol: string;
    price: number;
    change: number | null;
    changePercent: number | null;
    open: number | null;
    high: number | null;
    low: number | null;
    previousClose: number | null;
    volume: number | null;
}
export interface HistoricalQuote {
    date: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume?: number;
    adjustedClose?: number;
}
export declare class QuoteCacheService {
    /**
     * Round price to 2 decimal places for caching
     */
    private roundPrice;
    /**
     * Get cached quote if available and still fresh.
     *
     * @param symbol - Ticker to look up; matched case-insensitively.
     * @param cacheTTL - Maximum age in milliseconds. Defaults to
     *   {@link QUOTE_CACHE_TTL}. A row older than this — or one with no
     *   timestamp, which is how rows written before the column existed read back
     *   — is treated as a miss so the caller refetches. Pass `Infinity` to accept
     *   a cached quote at any age.
     */
    getCachedQuote(symbol: string, cacheTTL?: number): Promise<CachedQuote | null>;
    /**
     * Save quote to cache
     */
    saveQuoteToCache(quote: NormalizedQuote): Promise<void>;
    /**
     * Save multiple quotes to cache
     */
    saveQuotesToCache(quotes: NormalizedQuote[]): Promise<void>;
    /**
     * Save historical quotes to cache
     */
    saveHistoricalQuotes(symbol: string, quotes: HistoricalQuote[]): Promise<void>;
    /**
     * Get cached historical quotes
     */
    getCachedHistoricalQuotes(symbol: string, startDate?: string, endDate?: string): Promise<HistoricalQuote[]>;
    /**
     * Save fundamentals to cache
     */
    saveFundamentals(symbol: string, fundamentals: {
        peRatio?: number;
        eps?: number;
        dividendYield?: number;
        beta?: number;
        fiftyTwoWeekHigh?: number;
        fiftyTwoWeekLow?: number;
        fiftyDayAverage?: number;
        twoHundredDayAverage?: number;
        sharesOutstanding?: number;
        bookValue?: number;
        priceToBook?: number;
        trailingPE?: number;
        forwardPE?: number;
    }): Promise<void>;
    /**
     * Get cached fundamentals
     */
    getCachedFundamentals(symbol: string): Promise<{
        symbol: string;
        peRatio: number | null;
        eps: number | null;
        dividendYield: number | null;
        beta: number | null;
        fiftyTwoWeekHigh: number | null;
        fiftyTwoWeekLow: number | null;
        fiftyDayAverage: number | null;
        twoHundredDayAverage: number | null;
        sharesOutstanding: number | null;
        bookValue: number | null;
        priceToBook: number | null;
        trailingPE: number | null;
        forwardPE: number | null;
        lastFetched: Date;
        createdAt: Date;
        updatedAt: Date;
    } | null>;
    /**
     * Clear expired cache entries
     */
    clearExpiredCache(): Promise<void>;
}
export declare const quoteCacheService: QuoteCacheService;
export default quoteCacheService;
//# sourceMappingURL=quote-cache-service.d.ts.map