import { type CategorySummary, type ToolKind, type ToolSummary, type ToolsIndex } from "./types.js";
export declare const KNOWN_KINDS: readonly ["mcp", "plugin", "skill", "api", "cli", "library"];
export declare function normalizeText(input: string): string;
export declare function tokenize(input: string): string[];
export declare function levenshtein(a: string, b: string): number;
export declare function compareByRank(a: ToolSummary, b: ToolSummary): number;
export declare function normalizeKind(input: string): ToolKind | null;
export interface ResolveCategoryResult {
    category: CategorySummary | null;
    suggestions: CategorySummary[];
}
export declare function resolveCategory(input: string, categories: CategorySummary[]): ResolveCategoryResult;
export interface ResolveToolResult {
    match: ToolSummary | null;
    confidence: "exact" | "fuzzy" | "none";
    suggestions: ToolSummary[];
}
export declare function resolveTool(input: string, tools: ToolSummary[]): ResolveToolResult;
export interface SearchToolsOptions {
    query?: string;
    category?: string;
    kind?: string;
    rankedOnly?: boolean;
    limit?: number;
}
export interface SearchToolsResult {
    tools: ToolSummary[];
    totalMatched: number;
    rankedMatched: number;
    resolvedCategory?: CategorySummary;
    resolvedKind?: ToolKind;
    error?: string;
    suggestions?: ToolSummary[];
    categorySuggestions?: CategorySummary[];
}
export declare function searchTools(index: ToolsIndex, options: SearchToolsOptions): SearchToolsResult;
