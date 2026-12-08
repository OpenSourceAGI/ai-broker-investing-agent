/**
 * Shared trading types used across investing-* packages.
 * Kept here to avoid package cycles (stocks/strategies, strategy-signals,
 * prediction-markets all need these without depending on trading-agents).
 */
export interface StockData {
    date: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    [key: string]: number | string;
}
export interface TradeSignal {
    action: 'BUY' | 'SELL' | 'HOLD';
    confidence: number;
    reasoning: string;
    timestamp: Date;
}
export interface StructuredReport {
    /** Summary of key points */
    summary: string;
    /** Detailed findings */
    findings: string[];
    /** Recommendations */
    recommendations: string[];
    /** Confidence level */
    confidence?: 'High' | 'Medium' | 'Low';
    /** Supporting data */
    data?: Record<string, any>;
}
//# sourceMappingURL=types.d.ts.map