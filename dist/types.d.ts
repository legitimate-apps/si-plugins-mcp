export declare const VERSION = "0.1.0";
export declare const DEFAULT_BASE_URL = "https://superintelligence-plugins.com";
export type ToolKind = "mcp" | "plugin" | "skill" | "api" | "cli" | "library" | string;
export type Confidence = "high" | "medium" | "low" | "none" | string;
export interface CategorySummary {
    slug: string;
    name: string;
    blurb: string;
    url: string;
}
export interface ToolSummary {
    slug: string;
    name: string;
    kinds: ToolKind[];
    category: string;
    tagline: string;
    vendor: string | null;
    stars: number | null;
    pushed_at: string | null;
    approval: number | null;
    score: number | null;
    label: string;
    confidence: Confidence;
    authors: number;
    pos: number;
    neg: number;
    indexable: boolean;
    updated: string;
    news_date: string | null;
    url: string;
}
export interface ToolsIndex {
    source: string;
    generated_at: string;
    counts: {
        tools: number;
        ranked: number;
        categories: number;
    };
    method: string;
    categories: CategorySummary[];
    tools: ToolSummary[];
}
export interface AspectCount {
    pos: number;
    neg: number;
}
export interface BestListRank {
    title: string;
    rank: number;
    url: string;
}
export interface EvidenceQuote {
    quote: string;
    url: string;
    src: string;
    date: string;
    aspects: string[];
}
export interface NewsItem {
    date: string;
    text: string;
    url: string;
    src: string;
}
export interface ToolDetail {
    source: string;
    method: string;
    url: string;
    slug: string;
    name: string;
    kinds: ToolKind[];
    category: string;
    tagline: string;
    vendor: string | null;
    homepage: string | null;
    repo_url: string | null;
    license: string | null;
    stars: number | null;
    ranked: boolean;
    score: number | null;
    label: string;
    confidence: Confidence;
    approval: number | null;
    users: number;
    pos: number;
    neg: number;
    window_days: number;
    updated: string;
    sources: Record<string, number>;
    aspects: Record<string, AspectCount>;
    token_users: AspectCount | null;
    praised_for: string[];
    complaints: string[];
    best_lists: BestListRank[];
    evidence: {
        positive: EvidenceQuote[];
        negative: EvidenceQuote[];
    };
    news: NewsItem[];
}
export declare function isRankedSummary(tool: ToolSummary): boolean;
export declare function isRankedDetail(tool: ToolDetail): boolean;
