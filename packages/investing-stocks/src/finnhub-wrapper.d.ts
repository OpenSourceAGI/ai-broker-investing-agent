import type { HistoricalDataOptions, QuoteOptions, HistoricalDataResponse, FinnhubQuoteSummaryResponse, FinnhubSearchResponse, PeersResponse, RecommendationsResponse, FinancialsResponse, NewsResponse, ForexResponse } from "./types";
export type { HistoricalDataOptions, QuoteOptions };
export declare class FinnhubWrapper {
    /**
     * Get historical price data for a symbol (candles)
     * Uses Finnhub as primary source, falls back to Alpaca API if Finnhub fails
     */
    getHistoricalData(options: HistoricalDataOptions): Promise<HistoricalDataResponse>;
    /**
     * Get historical data from Alpaca API (fallback)
     * Tries direct HTTP API first (more reliable), then falls back to SDK
     */
    private getHistoricalDataFromAlpaca;
    /**
     * Direct HTTP API call to Alpaca Market Data API
     * Supports pagination for large date ranges (e.g., 5 years of data)
     */
    private getHistoricalDataFromAlpacaHttp;
    /**
     * Get quote summary for a symbol
     */
    getQuote(options: QuoteOptions): Promise<FinnhubQuoteSummaryResponse>;
    /**
     * Search for stocks by query
     */
    search(query: string): Promise<FinnhubSearchResponse>;
    /**
     * Get peer companies for a symbol
     */
    getPeers(symbol: string): Promise<PeersResponse>;
    /**
     * Get analyst recommendations for a symbol
     */
    getRecommendations(symbol: string): Promise<RecommendationsResponse>;
    /**
     * Get basic financials (metrics) for a symbol
     */
    getFinancials(symbol: string): Promise<FinancialsResponse>;
    /**
     * Get company news
     */
    getNews(symbol: string, from?: string, to?: string): Promise<NewsResponse>;
    /**
     * Get forex rates
     */
    getForexRate(baseCurrency: string, quoteCurrency: string): Promise<ForexResponse>;
}
export declare const finnhub: FinnhubWrapper;
//# sourceMappingURL=finnhub-wrapper.d.ts.map