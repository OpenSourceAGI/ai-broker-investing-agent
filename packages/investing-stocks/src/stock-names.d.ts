/**
 * Stock Names Data Export
 *
 * This module provides access to the stock names database.
 * Data format: [symbol, name, industryId, marketCap, cik]
 */
export type StockNameEntry = [
    symbol: string,
    name: string,
    industryId: number,
    marketCap: number,
    cik: number
];
/**
 * Array of all US stock symbols and their metadata.
 * Each entry contains: [symbol, name, industryId, marketCap, cik]
 */
export declare const stockNames: StockNameEntry[];
/**
 * Cleans a company name by removing common suffixes
 * @param name - The company name to clean
 * @returns The cleaned company name
 */
export declare function cleanCompanyName(name: string): string;
export default stockNames;
//# sourceMappingURL=stock-names.d.ts.map