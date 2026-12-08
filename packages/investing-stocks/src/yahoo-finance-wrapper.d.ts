/**
 * Yahoo Finance 2 Wrapper
 * Full-featured wrapper around yahoo-finance2 library
 * Supports: quote, quoteSummary, chart, historical, search, options, recommendations, and more
 */
import YahooFinance from "yahoo-finance2";
import type { YahooChartInterval } from "./finnhub-utils";
/**
 * Options that make yahoo-finance2 safe to share across requests on
 * Cloudflare Workers.
 *
 * yahoo-finance2 routes every fetch through one module-level queue (default
 * concurrency 4). When the queue is full, a waiting job is started from the
 * `.finally()` of whichever job finished before it - i.e. inside a *different*
 * request's async context. On Workers the Response is then bound to that other
 * request, and reading its body throws "Cannot perform I/O on behalf of a
 * different request (I/O type: ReadableStreamSource)".
 *
 * With unlimited concurrency and no interval the queue never defers a job, so
 * every fetch starts synchronously in the request that asked for it. The queue
 * is shared by every YahooFinance instance in the isolate and each call
 * re-applies its instance's queue options, so every instance must use these.
 */
export declare const WORKER_SAFE_YAHOO_FINANCE_OPTIONS: {
    readonly queue: {
        readonly concurrency: number;
        readonly interval: 0;
    };
};
/** Create a YahooFinance client that never runs one request's fetch in another's context. */
export declare function createYahooFinance(options?: ConstructorParameters<typeof YahooFinance>[0]): import("yahoo-finance2/createYahooFinance").YahooFinance & {
    readonly quoteCombine: typeof import("yahoo-finance2/other").quoteCombine;
    readonly autoc: typeof import("yahoo-finance2/modules").autoc;
    readonly chart: typeof import("yahoo-finance2/modules").chart;
    readonly dailyGainers: typeof import("yahoo-finance2/modules").dailyGainers;
    readonly dailyLosers: typeof import("yahoo-finance2/modules").dailyLosers;
    readonly fundamentalsTimeSeries: typeof import("yahoo-finance2/modules").fundamentalsTimeSeries;
    readonly historical: typeof import("yahoo-finance2/modules").historical;
    readonly insights: typeof import("yahoo-finance2/modules").insights;
    readonly options: typeof import("yahoo-finance2/modules").options;
    readonly quote: typeof import("yahoo-finance2/modules").quote;
    readonly quoteSummary: typeof import("yahoo-finance2/modules").quoteSummary;
    readonly recommendationsBySymbol: typeof import("yahoo-finance2/modules").recommendationsBySymbol;
    readonly screener: typeof import("yahoo-finance2/modules").screener;
    readonly search: typeof import("yahoo-finance2/modules").search;
    readonly trendingSymbols: typeof import("yahoo-finance2/modules").trendingSymbols;
};
/**
 * A single row of historical price data, shaped like the rows the deprecated
 * `yahooFinance.historical()` helper used to return.
 */
export interface HistoricalRow {
    date: Date;
    open: number;
    high: number;
    low: number;
    close: number;
    adjClose: number;
    volume: number;
}
/**
 * Convert `chart()` quotes into historical-style rows.
 *
 * Yahoo regularly returns rows where only some of the OHLCV fields are
 * populated (the in-progress session, halted symbols, dividend/split
 * timestamps). The deprecated `historical()` helper throws on those rows;
 * here we drop rows with no usable price at all and backfill the remaining
 * gaps from the fields that are present.
 */
export declare function normalizeChartQuotes(quotes: any[] | undefined): HistoricalRow[];
/**
 * Yahoo Finance Wrapper Class
 * Provides a comprehensive API for stock market data
 */
export declare class YahooFinanceWrapper {
    constructor();
    /**
     * Get real-time quote for a symbol
     * @param symbol - Stock symbol (e.g., "AAPL", "TSLA")
     * @param options - Additional quote options
     */
    getQuote(symbol: string, options?: any): Promise<{
        success: boolean;
        data: any;
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get multiple quotes at once
     * @param symbols - Array of stock symbols
     */
    getQuotes(symbols: string[]): Promise<{
        success: boolean;
        data: any;
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Build a quote from the chart endpoint.
     *
     * A fallback for when `quote()` fails: the chart endpoint needs no
     * cookie/crumb handshake, which is the part of `quote()` Yahoo most often
     * refuses for datacenter IPs. Returns quote-shaped fields so callers can
     * normalize it the same way as a `quote()` result.
     */
    getChartQuote(symbol: string): Promise<{
        success: boolean;
        data: {
            symbol: any;
            regularMarketPrice: number;
            regularMarketChange: number | null;
            regularMarketChangePercent: number | null;
            regularMarketOpen: number | null;
            regularMarketDayHigh: number | null;
            regularMarketDayLow: number | null;
            regularMarketPreviousClose: number | null;
            volume: number | null;
            currency: any;
            longName: any;
            shortName: any;
            exchange: any;
            fullExchangeName: any;
            regularMarketTime: any;
        };
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get historical price data
     *
     * Implemented on top of `chart()` rather than the deprecated `historical()`
     * helper. `historical()` throws ("Historical returned a result with SOME
     * (but not all) null values") whenever Yahoo returns a partially populated
     * row - which happens regularly for the in-progress trading session, for
     * halted symbols and around dividend/split timestamps. We normalize those
     * rows here instead of failing the whole request.
     *
     * @param symbol - Stock symbol
     * @param options - Historical data options (period1, period2, interval)
     */
    getHistorical(symbol: string, options?: {
        period1: Date | string | number;
        period2?: Date | string | number;
        interval?: YahooChartInterval;
    }): Promise<{
        success: boolean;
        data: HistoricalRow[];
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get chart data (more flexible than historical)
     * @param symbol - Stock symbol
     * @param options - Chart options
     */
    getChart(symbol: string, options?: {
        period1: Date | string | number;
        period2?: Date | string | number;
        interval?: "1m" | "5m" | "15m" | "1h" | "1d" | "1wk" | "1mo";
    }): Promise<{
        success: boolean;
        data: import("yahoo-finance2/modules/chart").ChartResultArray;
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get comprehensive quote summary with modules
     * Modules: assetProfile, balanceSheetHistory, cashflowStatementHistory,
     * defaultKeyStatistics, earnings, financialData, incomeStatementHistory, etc.
     */
    getQuoteSummary(symbol: string, modules?: string[]): Promise<{
        success: boolean;
        data: import("yahoo-finance2/modules/quoteSummary-iface").QuoteSummaryResult;
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Search for stocks by query
     * @param query - Search query (company name or symbol)
     */
    search(query: string, options?: {
        quotesCount?: number;
        newsCount?: number;
    }): Promise<{
        success: boolean;
        data: import("yahoo-finance2/modules/search").SearchResult;
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get options data (calls and puts)
     * @param symbol - Stock symbol
     * @param date - Expiration date (optional)
     */
    getOptions(symbol: string, date?: Date): Promise<{
        success: boolean;
        data: import("yahoo-finance2/modules/options").OptionsResult;
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get analyst recommendations
     * @param symbol - Stock symbol
     */
    getRecommendations(symbol: string): Promise<{
        success: boolean;
        data: import("yahoo-finance2/modules/recommendationsBySymbol").RecommendationsBySymbolResponse;
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get trending symbols
     * @param region - Region code (e.g., "US", "GB", "JP")
     */
    getTrending(region?: string): Promise<{
        success: boolean;
        data: import("yahoo-finance2/modules/trendingSymbols").TrendingSymbolsResult;
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get insights (company insights and recommendations)
     * @param symbol - Stock symbol
     */
    getInsights(symbol: string): Promise<{
        success: boolean;
        data: import("yahoo-finance2/modules/insights").InsightsResult;
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get fundamentals time series data
     * @param symbol - Stock symbol
     * @param options - Fundamentals options
     */
    getFundamentalsTimeSeries(symbol: string, options?: {
        period1?: Date | string;
        period2?: Date | string;
        type?: string;
    }): Promise<{
        success: boolean;
        data: import("yahoo-finance2/modules/fundamentalsTimeSeries").FundamentalsTimeSeriesResult[];
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Use stock screener to find stocks matching criteria
     * @param options - Screener options
     */
    screener(options: any): Promise<{
        success: boolean;
        data: import("yahoo-finance2/modules/screener").ScreenerResult;
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get company profile and financial data
     * @param symbol - Stock symbol
     */
    getCompanyProfile(symbol: string): Promise<{
        success: boolean;
        data: {
            assetProfile: import("yahoo-finance2/modules/quoteSummary-iface").AssetProfile | undefined;
            summaryProfile: import("yahoo-finance2/modules/quoteSummary-iface").SummaryProfile | undefined;
        };
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get financial statements
     * @param symbol - Stock symbol
     */
    getFinancialStatements(symbol: string): Promise<{
        success: boolean;
        data: {
            incomeStatement: import("yahoo-finance2/modules/quoteSummary-iface").IncomeStatementHistory | undefined;
            incomeStatementQuarterly: import("yahoo-finance2/modules/quoteSummary-iface").IncomeStatementHistory | undefined;
            balanceSheet: import("yahoo-finance2/modules/quoteSummary-iface").BalanceSheetHistory | undefined;
            balanceSheetQuarterly: import("yahoo-finance2/modules/quoteSummary-iface").BalanceSheetHistory | undefined;
            cashFlow: import("yahoo-finance2/modules/quoteSummary-iface").CashflowStatementHistory | undefined;
            cashFlowQuarterly: import("yahoo-finance2/modules/quoteSummary-iface").CashflowStatementHistory | undefined;
        };
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get key statistics
     * @param symbol - Stock symbol
     */
    getKeyStatistics(symbol: string): Promise<{
        success: boolean;
        data: {
            keyStatistics: import("yahoo-finance2/modules/quoteSummary-iface").DefaultKeyStatistics | undefined;
            summaryDetail: import("yahoo-finance2/modules/quoteSummary-iface").SummaryDetail | undefined;
        };
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get earnings data
     * @param symbol - Stock symbol
     */
    getEarnings(symbol: string): Promise<{
        success: boolean;
        data: {
            earnings: import("yahoo-finance2/modules/quoteSummary-iface").QuoteSummaryEarnings | undefined;
            earningsHistory: import("yahoo-finance2/modules/quoteSummary-iface").EarningsHistory | undefined;
            earningsTrend: import("yahoo-finance2/modules/quoteSummary-iface").EarningsTrend | undefined;
            calendarEvents: import("yahoo-finance2/modules/quoteSummary-iface").CalendarEvents | undefined;
        };
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get ownership data (institutional and insider)
     * @param symbol - Stock symbol
     */
    getOwnership(symbol: string): Promise<{
        success: boolean;
        data: {
            institutionOwnership: import("yahoo-finance2/modules/quoteSummary-iface").Ownership | undefined;
            fundOwnership: import("yahoo-finance2/modules/quoteSummary-iface").Ownership | undefined;
            insiderHolders: import("yahoo-finance2/modules/quoteSummary-iface").Holders | undefined;
            insiderTransactions: import("yahoo-finance2/modules/quoteSummary-iface").InsiderTransactions | undefined;
            majorHoldersBreakdown: import("yahoo-finance2/modules/quoteSummary-iface").MajorHoldersBreakdown | undefined;
        };
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get SEC filings
     * @param symbol - Stock symbol
     */
    getSECFilings(symbol: string): Promise<{
        success: boolean;
        data: import("yahoo-finance2/modules/quoteSummary-iface").SECFilings | undefined;
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
    /**
     * Get multiple data points at once for comprehensive analysis
     * @param symbol - Stock symbol
     */
    getComprehensiveData(symbol: string): Promise<{
        success: boolean;
        data: {
            quote: any;
            summary: import("yahoo-finance2/modules/quoteSummary-iface").QuoteSummaryResult | undefined;
            historical: HistoricalRow[] | undefined;
            recommendations: import("yahoo-finance2/modules/recommendationsBySymbol").RecommendationsBySymbolResponse | undefined;
        };
        error?: undefined;
    } | {
        success: boolean;
        error: any;
        data?: undefined;
    }>;
}
export declare const yahooFinanceWrapper: YahooFinanceWrapper;
export declare const yahooFinance: YahooFinanceWrapper;
export default yahooFinanceWrapper;
//# sourceMappingURL=yahoo-finance-wrapper.d.ts.map