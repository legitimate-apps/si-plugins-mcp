import { SiPluginsClient } from "./client.js";
export interface ToolRunResult {
    text: string;
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
}
export interface SearchToolsInput {
    query?: string;
    category?: string;
    kind?: string;
    ranked_only?: boolean;
    limit?: number;
}
export interface GetToolInput {
    tool: string;
    detail?: "compact" | "full";
}
export interface CompareToolsInput {
    tools: string[];
}
export declare function runSearchTools(client: SiPluginsClient, input: SearchToolsInput): Promise<ToolRunResult>;
export declare function runGetTool(client: SiPluginsClient, input: GetToolInput): Promise<ToolRunResult>;
export declare function runCompareTools(client: SiPluginsClient, input: CompareToolsInput): Promise<ToolRunResult>;
export declare function runListCategories(client: SiPluginsClient): Promise<ToolRunResult>;
