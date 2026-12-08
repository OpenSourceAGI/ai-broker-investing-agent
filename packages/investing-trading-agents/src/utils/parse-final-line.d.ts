/** Choose the closing marker first; a malformed ending never revives an old vote. */
export declare function parseFinalLine(text: string, marker: string, allowed: readonly string[] | ((value: string) => boolean)): {
    value: string | null;
    reason?: string;
};
export declare const wholeNumberToken: (value: string) => boolean;
//# sourceMappingURL=parse-final-line.d.ts.map