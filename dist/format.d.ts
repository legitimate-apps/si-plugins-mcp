import { type AspectCount, type CategorySummary, type ToolDetail, type ToolSummary, type ToolsIndex } from "./types.js";
export declare function formatRatingSummary(tool: Pick<ToolSummary, "indexable" | "score" | "label" | "approval" | "authors">): string;
export declare function formatRatingDetail(tool: ToolDetail): string;
export declare function formatTokenVerdict(tokenUsers: AspectCount | null): string;
export declare function formatSearchText(opts: {
    index: ToolsIndex;
    tools: ToolSummary[];
    totalMatched: number;
    rankedMatched: number;
    query?: string;
    resolvedCategory?: CategorySummary;
    resolvedKind?: string;
    rankedOnly?: boolean;
}): string;
export declare function formatToolDetailText(detail: ToolDetail, mode: "compact" | "full", note?: string): string;
export declare function formatToolSummaryFallbackText(summary: ToolSummary, methodUrl: string, note: string): string;
export interface ComparedToolEntry {
    summary: ToolSummary;
    detail: ToolDetail | null;
    detailUnavailable?: boolean;
}
export declare function formatCompareText(entries: ComparedToolEntry[], methodUrl: string): string;
export declare function formatCategoriesText(index: ToolsIndex): string;
