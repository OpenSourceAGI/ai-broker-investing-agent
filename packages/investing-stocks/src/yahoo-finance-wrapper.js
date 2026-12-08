/**
 * Yahoo Finance 2 Wrapper
 * Full-featured wrapper around yahoo-finance2 library
 * Supports: quote, quoteSummary, chart, historical, search, options, recommendations, and more
 */
import YahooFinance from "yahoo-finance2";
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
export const WORKER_SAFE_YAHOO_FINANCE_OPTIONS = {
    queue: { concurrency: Infinity, interval: 0 },
};
/** Create a YahooFinance client that never runs one request's fetch in another's context. */
export function createYahooFinance(options = {}) {
    return new YahooFinance({
        ...options,
        queue: { ...options?.queue, ...WORKER_SAFE_YAHOO_FINANCE_OPTIONS.queue },
    });
}
const yf = createYahooFinance();
function toFiniteNumber(value) {
    if (value === null || value === undefined)
        return null;
    const num = typeof value === "number" ? value : Number(value);
    return Number.isFinite(num) ? num : null;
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
export function normalizeChartQuotes(quotes) {
    if (!Array.isArray(quotes))
        return [];
    const rows = [];
    for (const quote of quotes) {
        if (!quote)
            continue;
        const date = quote.date instanceof Date ? quote.date : new Date(quote.date);
        if (Number.isNaN(date.getTime()))
            continue;
        const close = toFiniteNumber(quote.close);
        const open = toFiniteNumber(quote.open);
        const high = toFiniteNumber(quote.high);
        const low = toFiniteNumber(quote.low);
        const adjClose = toFiniteNumber(quote.adjclose ?? quote.adjClose);
        // Fall back to any price we do have, so a partially filled row is still
        // usable rather than being dropped entirely.
        const reference = close ?? open ?? adjClose ?? high ?? low;
        if (reference === null)
            continue; // No usable price data in this row
        rows.push({
            date,
            open: open ?? reference,
            high: high ?? Math.max(open ?? reference, close ?? reference),
            low: low ?? Math.min(open ?? reference, close ?? reference),
            close: close ?? reference,
            adjClose: adjClose ?? close ?? reference,
            volume: toFiniteNumber(quote.volume) ?? 0,
        });
    }
    return rows;
}
/**
 * Yahoo Finance Wrapper Class
 * Provides a comprehensive API for stock market data
 */
export class YahooFinanceWrapper {
    constructor() {
        // Using the singleton yf instance created above
    }
    /**
     * Get real-time quote for a symbol
     * @param symbol - Stock symbol (e.g., "AAPL", "TSLA")
     * @param options - Additional quote options
     */
    async getQuote(symbol, options) {
        try {
            // Not quoteCombine(): it batches calls through one module-level debounce
            // timer, so a second request's call clears the first request's timer and
            // the combined fetch runs in whichever request came last. On Workers a
            // request's timers die with it, leaving the others to hang until our 10s
            // timeout ("All sources failed"). Its strict result validation also
            // rejected every symbol in the batch when Yahoo's payload drifted.
            const quote = await yf.quote(symbol, options, { validateResult: false });
            if (!quote) {
                return { success: false, error: `No quote returned for ${symbol}` };
            }
            return {
                success: true,
                data: quote,
            };
        }
        catch (error) {
            console.error(`Yahoo Finance quote error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch quote",
            };
        }
    }
    /**
     * Get multiple quotes at once
     * @param symbols - Array of stock symbols
     */
    async getQuotes(symbols) {
        try {
            const quotes = await yf.quote(symbols, { return: "array" }, { validateResult: false });
            return {
                success: true,
                data: quotes,
            };
        }
        catch (error) {
            console.error("Yahoo Finance quotes error:", error);
            return {
                success: false,
                error: error.message || "Failed to fetch quotes",
            };
        }
    }
    /**
     * Build a quote from the chart endpoint.
     *
     * A fallback for when `quote()` fails: the chart endpoint needs no
     * cookie/crumb handshake, which is the part of `quote()` Yahoo most often
     * refuses for datacenter IPs. Returns quote-shaped fields so callers can
     * normalize it the same way as a `quote()` result.
     */
    async getChartQuote(symbol) {
        try {
            const chart = await yf.chart(symbol, {
                period1: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
                interval: "1d",
            }, { validateResult: false });
            const meta = chart?.meta;
            const price = toFiniteNumber(meta?.regularMarketPrice);
            if (!meta || price === null || price <= 0) {
                return { success: false, error: `No chart price returned for ${symbol}` };
            }
            // The close of the session before the latest bar. `chartPreviousClose`
            // is the close before the whole range, not the previous day.
            const rows = normalizeChartQuotes(chart.quotes);
            const previousClose = toFiniteNumber(meta.previousClose) ??
                (rows.length >= 2 ? rows[rows.length - 2].close : null);
            const change = previousClose !== null ? price - previousClose : null;
            return {
                success: true,
                data: {
                    symbol: meta.symbol ?? symbol,
                    regularMarketPrice: price,
                    regularMarketChange: change,
                    regularMarketChangePercent: change !== null && previousClose ? (change / previousClose) * 100 : null,
                    regularMarketOpen: rows.length > 0 ? rows[rows.length - 1].open : null,
                    regularMarketDayHigh: toFiniteNumber(meta.regularMarketDayHigh),
                    regularMarketDayLow: toFiniteNumber(meta.regularMarketDayLow),
                    regularMarketPreviousClose: previousClose,
                    volume: toFiniteNumber(meta.regularMarketVolume),
                    currency: meta.currency ?? null,
                    longName: meta.longName ?? null,
                    shortName: meta.shortName ?? null,
                    exchange: meta.exchangeName ?? null,
                    fullExchangeName: meta.fullExchangeName ?? null,
                    regularMarketTime: meta.regularMarketTime ?? null,
                },
            };
        }
        catch (error) {
            console.error(`Yahoo Finance chart quote error for ${symbol}:`, error?.message || error);
            return {
                success: false,
                error: error?.message || "Failed to fetch chart quote",
            };
        }
    }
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
    async getHistorical(symbol, options) {
        try {
            const period1 = options?.period1 ?? new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
            const period2 = options?.period2 ?? new Date();
            const interval = options?.interval || "1d";
            const chart = await yf.chart(symbol, { period1, period2, interval }, { validateResult: false });
            const data = normalizeChartQuotes(chart?.quotes);
            return {
                success: true,
                data,
            };
        }
        catch (error) {
            console.error(`Yahoo Finance historical error for ${symbol}:`, error?.message || error);
            return {
                success: false,
                error: error.message || "Failed to fetch historical data",
            };
        }
    }
    /**
     * Get chart data (more flexible than historical)
     * @param symbol - Stock symbol
     * @param options - Chart options
     */
    async getChart(symbol, options) {
        try {
            const data = await yf.chart(symbol, {
                period1: options?.period1 || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                period2: options?.period2 || new Date(),
                interval: options?.interval || "1d",
            });
            return {
                success: true,
                data,
            };
        }
        catch (error) {
            console.error(`Yahoo Finance chart error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch chart data",
            };
        }
    }
    /**
     * Get comprehensive quote summary with modules
     * Modules: assetProfile, balanceSheetHistory, cashflowStatementHistory,
     * defaultKeyStatistics, earnings, financialData, incomeStatementHistory, etc.
     */
    async getQuoteSummary(symbol, modules) {
        try {
            const defaultModules = modules || [
                "assetProfile",
                "summaryDetail",
                "financialData",
                "defaultKeyStatistics",
                "calendarEvents",
                "recommendationTrend",
                "earnings",
                "earningsTrend",
            ];
            const data = await yf.quoteSummary(symbol, {
                modules: defaultModules,
            });
            return {
                success: true,
                data,
            };
        }
        catch (error) {
            console.error(`Yahoo Finance quoteSummary error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch quote summary",
            };
        }
    }
    /**
     * Search for stocks by query
     * @param query - Search query (company name or symbol)
     */
    async search(query, options) {
        try {
            const data = await yf.search(query, {
                quotesCount: options?.quotesCount || 10,
                newsCount: options?.newsCount || 5,
            });
            return {
                success: true,
                data,
            };
        }
        catch (error) {
            console.error(`Yahoo Finance search error for "${query}":`, error);
            return {
                success: false,
                error: error.message || "Failed to search",
            };
        }
    }
    /**
     * Get options data (calls and puts)
     * @param symbol - Stock symbol
     * @param date - Expiration date (optional)
     */
    async getOptions(symbol, date) {
        try {
            const data = await yf.options(symbol, date ? { date } : undefined);
            return {
                success: true,
                data,
            };
        }
        catch (error) {
            console.error(`Yahoo Finance options error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch options data",
            };
        }
    }
    /**
     * Get analyst recommendations
     * @param symbol - Stock symbol
     */
    async getRecommendations(symbol) {
        try {
            const data = await yf.recommendationsBySymbol(symbol);
            return {
                success: true,
                data,
            };
        }
        catch (error) {
            console.error(`Yahoo Finance recommendations error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch recommendations",
            };
        }
    }
    /**
     * Get trending symbols
     * @param region - Region code (e.g., "US", "GB", "JP")
     */
    async getTrending(region = "US") {
        try {
            const data = await yf.trendingSymbols(region);
            return {
                success: true,
                data,
            };
        }
        catch (error) {
            console.error(`Yahoo Finance trending error for ${region}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch trending symbols",
            };
        }
    }
    /**
     * Get insights (company insights and recommendations)
     * @param symbol - Stock symbol
     */
    async getInsights(symbol) {
        try {
            const data = await yf.insights(symbol);
            return {
                success: true,
                data,
            };
        }
        catch (error) {
            console.error(`Yahoo Finance insights error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch insights",
            };
        }
    }
    /**
     * Get fundamentals time series data
     * @param symbol - Stock symbol
     * @param options - Fundamentals options
     */
    async getFundamentalsTimeSeries(symbol, options) {
        try {
            const data = await yf.fundamentalsTimeSeries(symbol, options);
            return {
                success: true,
                data,
            };
        }
        catch (error) {
            console.error(`Yahoo Finance fundamentalsTimeSeries error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch fundamentals time series",
            };
        }
    }
    /**
     * Use stock screener to find stocks matching criteria
     * @param options - Screener options
     */
    async screener(options) {
        try {
            const data = await yf.screener(options);
            return {
                success: true,
                data,
            };
        }
        catch (error) {
            console.error("Yahoo Finance screener error:", error);
            return {
                success: false,
                error: error.message || "Failed to run screener",
            };
        }
    }
    /**
     * Get company profile and financial data
     * @param symbol - Stock symbol
     */
    async getCompanyProfile(symbol) {
        try {
            const data = await yf.quoteSummary(symbol, {
                modules: ["assetProfile", "summaryProfile"],
            });
            return {
                success: true,
                data: {
                    assetProfile: data.assetProfile,
                    summaryProfile: data.summaryProfile,
                },
            };
        }
        catch (error) {
            console.error(`Yahoo Finance company profile error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch company profile",
            };
        }
    }
    /**
     * Get financial statements
     * @param symbol - Stock symbol
     */
    async getFinancialStatements(symbol) {
        try {
            const data = await yf.quoteSummary(symbol, {
                modules: [
                    "incomeStatementHistory",
                    "incomeStatementHistoryQuarterly",
                    "balanceSheetHistory",
                    "balanceSheetHistoryQuarterly",
                    "cashflowStatementHistory",
                    "cashflowStatementHistoryQuarterly",
                ],
            });
            return {
                success: true,
                data: {
                    incomeStatement: data.incomeStatementHistory,
                    incomeStatementQuarterly: data.incomeStatementHistoryQuarterly,
                    balanceSheet: data.balanceSheetHistory,
                    balanceSheetQuarterly: data.balanceSheetHistoryQuarterly,
                    cashFlow: data.cashflowStatementHistory,
                    cashFlowQuarterly: data.cashflowStatementHistoryQuarterly,
                },
            };
        }
        catch (error) {
            console.error(`Yahoo Finance financial statements error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch financial statements",
            };
        }
    }
    /**
     * Get key statistics
     * @param symbol - Stock symbol
     */
    async getKeyStatistics(symbol) {
        try {
            const data = await yf.quoteSummary(symbol, {
                modules: ["defaultKeyStatistics", "summaryDetail"],
            });
            return {
                success: true,
                data: {
                    keyStatistics: data.defaultKeyStatistics,
                    summaryDetail: data.summaryDetail,
                },
            };
        }
        catch (error) {
            console.error(`Yahoo Finance key statistics error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch key statistics",
            };
        }
    }
    /**
     * Get earnings data
     * @param symbol - Stock symbol
     */
    async getEarnings(symbol) {
        try {
            const data = await yf.quoteSummary(symbol, {
                modules: [
                    "earnings",
                    "earningsHistory",
                    "earningsTrend",
                    "calendarEvents",
                ],
            });
            return {
                success: true,
                data: {
                    earnings: data.earnings,
                    earningsHistory: data.earningsHistory,
                    earningsTrend: data.earningsTrend,
                    calendarEvents: data.calendarEvents,
                },
            };
        }
        catch (error) {
            console.error(`Yahoo Finance earnings error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch earnings data",
            };
        }
    }
    /**
     * Get ownership data (institutional and insider)
     * @param symbol - Stock symbol
     */
    async getOwnership(symbol) {
        try {
            const data = await yf.quoteSummary(symbol, {
                modules: [
                    "institutionOwnership",
                    "fundOwnership",
                    "insiderHolders",
                    "insiderTransactions",
                    "majorHoldersBreakdown",
                ],
            });
            return {
                success: true,
                data: {
                    institutionOwnership: data.institutionOwnership,
                    fundOwnership: data.fundOwnership,
                    insiderHolders: data.insiderHolders,
                    insiderTransactions: data.insiderTransactions,
                    majorHoldersBreakdown: data.majorHoldersBreakdown,
                },
            };
        }
        catch (error) {
            console.error(`Yahoo Finance ownership error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch ownership data",
            };
        }
    }
    /**
     * Get SEC filings
     * @param symbol - Stock symbol
     */
    async getSECFilings(symbol) {
        try {
            const data = await yf.quoteSummary(symbol, {
                modules: ["secFilings"],
            });
            return {
                success: true,
                data: data.secFilings,
            };
        }
        catch (error) {
            console.error(`Yahoo Finance SEC filings error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch SEC filings",
            };
        }
    }
    /**
     * Get multiple data points at once for comprehensive analysis
     * @param symbol - Stock symbol
     */
    async getComprehensiveData(symbol) {
        try {
            const [quote, quoteSummary, historical, recommendations] = await Promise.all([
                this.getQuote(symbol),
                this.getQuoteSummary(symbol),
                this.getHistorical(symbol, {
                    period1: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000),
                }),
                this.getRecommendations(symbol),
            ]);
            return {
                success: true,
                data: {
                    quote: quote.data,
                    summary: quoteSummary.data,
                    historical: historical.data,
                    recommendations: recommendations.data,
                },
            };
        }
        catch (error) {
            console.error(`Yahoo Finance comprehensive data error for ${symbol}:`, error);
            return {
                success: false,
                error: error.message || "Failed to fetch comprehensive data",
            };
        }
    }
}
// Export singleton instance
export const yahooFinanceWrapper = new YahooFinanceWrapper();
// Export alias for convenience
export const yahooFinance = yahooFinanceWrapper;
// Export default
export default yahooFinanceWrapper;
//# sourceMappingURL=yahoo-finance-wrapper.js.map