import { type ToolDetail, type ToolsIndex } from "./types.js";
export type FetchErrorKind = "timeout" | "network" | "http" | "parse";
export declare class SiPluginsFetchError extends Error {
    readonly kind: FetchErrorKind;
    readonly url: string;
    readonly status?: number;
    readonly retryable: boolean;
    constructor(opts: {
        message: string;
        kind: FetchErrorKind;
        url: string;
        status?: number;
        retryable: boolean;
        cause?: unknown;
    });
}
export interface SiPluginsClientOptions {
    baseUrl?: string;
    ttlMs?: number;
    timeoutMs?: number;
    userAgent?: string;
    fetchImpl?: typeof fetch;
    now?: () => number;
}
export declare class SiPluginsClient {
    readonly baseUrl: string;
    private readonly ttlMs;
    private readonly timeoutMs;
    private readonly userAgent;
    private readonly fetchImpl;
    private readonly now;
    private indexCache;
    private indexInFlight;
    private readonly detailCache;
    private readonly detailInFlight;
    constructor(options?: SiPluginsClientOptions);
    getIndex(): Promise<ToolsIndex>;
    getToolDetail(slug: string): Promise<ToolDetail>;
    clearCache(): void;
    private fetchJson;
}
